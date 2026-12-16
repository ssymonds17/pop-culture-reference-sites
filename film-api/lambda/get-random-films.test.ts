import { handler } from "./get-random-films"
import * as mongodb from "./mongodb"
import * as utils from "./utils"

jest.mock("./mongodb")
jest.mock("./utils")

const mockConnectToDatabase = mongodb.connectToDatabase as jest.Mock
const mockGetRandomFilms = mongodb.getRandomFilms as jest.Mock
const mockCreateApiResponse = utils.createApiResponse as jest.Mock
const mockLogger = utils.logger as any

const query = (queryStringParameters: Record<string, string>) =>
  handler({ queryStringParameters })

describe("get-random-films handler", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLogger.error = jest.fn()
    mockCreateApiResponse.mockImplementation((status, body) => ({
      statusCode: status,
      body: JSON.stringify(body),
    }))
    mockGetRandomFilms.mockResolvedValue([])
  })

  it("should use no filters when there are no query parameters", async () => {
    await handler({})

    expect(mockGetRandomFilms).toHaveBeenCalledWith({})
  })

  it("should read the filters", async () => {
    await query({ watched: "true", yearStart: "1990", yearEnd: "2000", genres: "Drama, War", count: "3" })

    expect(mockGetRandomFilms).toHaveBeenCalledWith({
      watched: true,
      yearStart: 1990,
      yearEnd: 2000,
      genres: ["Drama", "War"],
      count: 3,
    })
  })

  it("should read a watched value other than true as false", async () => {
    await query({ watched: "no" })

    expect(mockGetRandomFilms).toHaveBeenCalledWith({ watched: false })
  })

  it("should return the films and their count", async () => {
    const films = [{ title: "Film One" }]
    mockGetRandomFilms.mockResolvedValueOnce(films)

    await handler({})

    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, { data: films, count: 1 })
  })

  it.each(["yearStart", "yearEnd", "count"])(
    "should return 400 without a query when %s is not a number",
    async (name) => {
      await query({ [name]: "abc" })

      expect(mockConnectToDatabase).not.toHaveBeenCalled()
      expect(mockGetRandomFilms).not.toHaveBeenCalled()
      expect(mockCreateApiResponse).toHaveBeenCalledWith(400, {
        message: `${name} must be a number`,
      })
    },
  )

  it("should return 502 when the query fails", async () => {
    mockGetRandomFilms.mockRejectedValueOnce(new Error("db down"))

    await handler({})

    expect(mockLogger.error).toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, { message: "Could not get random films" })
  })
})
