import { handler } from "./get-director-by-person-id"
import * as mongodb from "./mongodb"
import * as utils from "./utils"

jest.mock("./mongodb")
jest.mock("./utils")

const mockGetDirectorByTmdbPersonId = mongodb.getDirectorByTmdbPersonId as jest.Mock
const mockCreateApiResponse = utils.createApiResponse as jest.Mock
const mockLogger = utils.logger as any

describe("get-director-by-person-id handler", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLogger.error = jest.fn()
    mockCreateApiResponse.mockImplementation((status, body) => ({
      statusCode: status,
      body: JSON.stringify(body),
    }))
  })

  it("should return the director", async () => {
    const director = { displayName: "Michael Mann" }
    mockGetDirectorByTmdbPersonId.mockResolvedValueOnce(director)

    await handler({ pathParameters: { tmdbPersonId: "1032" } })

    expect(mockGetDirectorByTmdbPersonId).toHaveBeenCalledWith("1032")
    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, { data: director })
  })

  it("should return 404 when the director does not exist", async () => {
    mockGetDirectorByTmdbPersonId.mockResolvedValueOnce(null)

    await handler({ pathParameters: { tmdbPersonId: "1" } })

    expect(mockCreateApiResponse).toHaveBeenCalledWith(404, { message: "Director not found" })
  })

  it("should return 502 when the ID is missing", async () => {
    await handler({ pathParameters: {} })

    expect(mockGetDirectorByTmdbPersonId).not.toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, { message: "Could not get director" })
  })

  it("should return 502 when the query fails", async () => {
    mockGetDirectorByTmdbPersonId.mockRejectedValueOnce(new Error("db down"))

    await handler({ pathParameters: { tmdbPersonId: "1032" } })

    expect(mockLogger.error).toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, { message: "Could not get director" })
  })
})
