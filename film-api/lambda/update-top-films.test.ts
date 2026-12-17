import { handler } from "./update-top-films"
import { requireAuth } from "./auth"
import * as mongodb from "./mongodb"
import * as utils from "./utils"
import Film from "./mongodb/models/film"

jest.mock("./mongodb")
jest.mock("./mongodb/models/film")
jest.mock("./utils")
jest.mock("./auth", () => ({
  requireAuth: jest.fn(
    (handler: (event: any, userId: string) => Promise<any>) => (event: any) =>
      handler(event, "user1"),
  ),
}))

const authWrappedHandler = (requireAuth as jest.Mock).mock.results[0]?.value
const mockConnectToDatabase = mongodb.connectToDatabase as jest.Mock
const mockGetEligibleFilmIdsByTier = mongodb.getEligibleFilmIdsByTier as jest.Mock
const mockUpdateTopFilms = mongodb.updateTopFilms as jest.Mock
const mockCreateApiResponse = utils.createApiResponse as jest.Mock
const mockLogger = utils.logger as any

const ratings: Record<string, number> = { ten: 10, nineA: 9, nineB: 9, eight: 8 }
const mockFilmFind = jest.fn()
Film.find = mockFilmFind as any

const validOrder = ["ten", "nineA", "nineB", "eight"]
const send = (filmIds: unknown) => handler({ body: JSON.stringify({ filmIds }) })

describe("update-top-films handler", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLogger.error = jest.fn()
    mockCreateApiResponse.mockImplementation((status, body) => ({
      statusCode: status,
      body: JSON.stringify(body),
    }))
    mockConnectToDatabase.mockResolvedValue(undefined)
    mockGetEligibleFilmIdsByTier.mockResolvedValue({
      tens: ["ten"],
      nines: ["nineA", "nineB"],
      eights: ["eight"],
    })
    mockFilmFind.mockReturnValue({
      select: () => ({
        exec: async () => Object.entries(ratings).map(([_id, rating]) => ({ _id, rating })),
      }),
    })
    mockUpdateTopFilms.mockImplementation(async (filmIds: string[]) => ({ filmIds }))
  })

  it("should require authentication", () => {
    expect(handler).toBe(authWrappedHandler)
  })

  it("should store a valid order and return it", async () => {
    const order = ["ten", "nineB", "nineA", "eight"]

    await send(order)

    expect(mockUpdateTopFilms).toHaveBeenCalledWith(order)
    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, {
      filmIds: order,
      total: 4,
      message: "Successfully updated top films rankings",
    })
  })

  it.each([
    ["filmIds is missing", undefined, "filmIds array is required"],
    ["filmIds is not an array", "ten", "filmIds array is required"],
    ["filmIds is empty", [], "filmIds array cannot be empty"],
    [
      "an ID is sent twice",
      ["ten", "ten", "nineA", "eight"],
      "Duplicate film IDs found in the submitted list",
    ],
    [
      "an eligible film is left out",
      ["ten", "nineA", "nineB"],
      "Film count mismatch: expected 4 eligible films, got 3",
    ],
    [
      "a film is not eligible",
      ["ten", "nineA", "nineB", "seven"],
      "Film seven is not eligible (must be rated 8, 9, or 10)",
    ],
    [
      "a 9 is above a 10",
      ["nineA", "ten", "nineB", "eight"],
      "Tier ordering violated at index 1: a 10-rated film cannot appear below a 9-rated film",
    ],
  ])("should return 400 without an update when %s", async (_case, filmIds, message) => {
    await send(filmIds)

    expect(mockUpdateTopFilms).not.toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(400, { message })
  })

  it.each([
    ["not valid JSON", "{not json"],
    ["empty", undefined],
    ["empty from API Gateway", null],
  ])("should return 400 when the body is %s", async (_case, body) => {
    await handler({ body })

    expect(mockUpdateTopFilms).not.toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(400, {
      message: "Request body must be valid JSON",
    })
  })

  it("should return 400 when the body is null", async () => {
    await handler({ body: "null" })

    expect(mockConnectToDatabase).not.toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(400, { message: "filmIds array is required" })
  })

  it("should return 502 without the error text when the database fails", async () => {
    mockConnectToDatabase.mockRejectedValueOnce(new Error("db down"))

    await send(validOrder)

    expect(mockLogger.error).toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, {
      message: "Could not update top films",
    })
  })

  it("should return 502 when the update stores nothing", async () => {
    mockUpdateTopFilms.mockResolvedValueOnce(null)

    await send(validOrder)

    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, {
      message: "Could not update top films",
    })
  })

  it("should return 502 for a thrown value that is not an Error", async () => {
    mockConnectToDatabase.mockRejectedValueOnce("db down")

    await send(validOrder)

    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, {
      message: "Could not update top films",
    })
  })
})
