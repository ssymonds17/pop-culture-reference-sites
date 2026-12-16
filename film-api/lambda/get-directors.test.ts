import { handler } from "./get-directors"
import * as mongodb from "./mongodb"
import * as utils from "./utils"

jest.mock("./mongodb")
jest.mock("./utils")

const mockGetDirectors = mongodb.getDirectors as jest.Mock
const mockCreateApiResponse = utils.createApiResponse as jest.Mock
const mockLogger = utils.logger as any

describe("get-directors handler", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLogger.error = jest.fn()
    mockCreateApiResponse.mockImplementation((status, body) => ({
      statusCode: status,
      body: JSON.stringify(body),
    }))
  })

  it("should sort by total points when no sort is given", async () => {
    mockGetDirectors.mockResolvedValueOnce([])

    await handler({})

    expect(mockGetDirectors).toHaveBeenCalledWith("totalPoints")
  })

  it("should pass the given sort through", async () => {
    mockGetDirectors.mockResolvedValueOnce([])

    await handler({ queryStringParameters: { sortBy: "totalFilms" } })

    expect(mockGetDirectors).toHaveBeenCalledWith("totalFilms")
  })

  it("should return the directors and their count", async () => {
    const directors = [{ displayName: "Michael Mann" }]
    mockGetDirectors.mockResolvedValueOnce(directors)

    await handler({})

    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, { data: directors, count: 1 })
  })

  it("should return 502 when the query fails", async () => {
    mockGetDirectors.mockRejectedValueOnce(new Error("db down"))

    await handler({})

    expect(mockLogger.error).toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, { message: "Could not get directors" })
  })
})
