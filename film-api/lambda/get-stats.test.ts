import { handler } from "./get-stats"
import * as mongodb from "./mongodb"
import * as utils from "./utils"

jest.mock("./mongodb")
jest.mock("./utils")

const mockGetOverallStats = mongodb.getOverallStats as jest.Mock
const mockCreateApiResponse = utils.createApiResponse as jest.Mock
const mockLogger = utils.logger as any

describe("get-stats handler", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLogger.error = jest.fn()
    mockCreateApiResponse.mockImplementation((status, body) => ({
      statusCode: status,
      body: JSON.stringify(body),
    }))
  })

  it("should return the overall stats", async () => {
    const stats = { totalFilms: 10 }
    mockGetOverallStats.mockResolvedValueOnce(stats)

    await handler({})

    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, { data: stats })
  })

  it("should return 502 when the query fails", async () => {
    mockGetOverallStats.mockRejectedValueOnce(new Error("db down"))

    await handler({})

    expect(mockLogger.error).toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, { message: "Could not get overall stats" })
  })
})
