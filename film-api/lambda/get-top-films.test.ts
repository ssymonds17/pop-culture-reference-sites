import { handler } from "./get-top-films"
import * as mongodb from "./mongodb"
import * as utils from "./utils"

jest.mock("./mongodb")
jest.mock("./utils")

const mockGetTopFilms = mongodb.getTopFilms as jest.Mock
const mockCreateApiResponse = utils.createApiResponse as jest.Mock
const mockLogger = utils.logger as any

const filmDoc = (title: string) => ({ toObject: () => ({ _id: title, title }) })

describe("get-top-films handler", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLogger.error = jest.fn()
    mockCreateApiResponse.mockImplementation((status, body) => ({
      statusCode: status,
      body: JSON.stringify(body),
    }))
  })

  it.each([
    ["there is no list", null],
    ["the list is empty", { filmIds: [] }],
  ])("should return an empty list when %s", async (_case, topFilms) => {
    mockGetTopFilms.mockResolvedValueOnce(topFilms)

    await handler()

    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, {
      films: [],
      total: 0,
      message: "No top films found",
    })
  })

  it("should rank the films from 1 in list order", async () => {
    mockGetTopFilms.mockResolvedValueOnce({ filmIds: [filmDoc("Heat"), filmDoc("Alien")] })

    await handler()

    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, {
      films: [
        { _id: "Heat", title: "Heat", rank: 1 },
        { _id: "Alien", title: "Alien", rank: 2 },
      ],
      total: 2,
      message: "Successfully retrieved top films",
    })
  })

  it("should return 500 when the query fails", async () => {
    mockGetTopFilms.mockRejectedValueOnce(new Error("db down"))

    await handler()

    expect(mockLogger.error).toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(500, { message: "Could not retrieve top films" })
  })
})
