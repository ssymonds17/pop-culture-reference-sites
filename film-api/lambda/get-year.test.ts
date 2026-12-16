import { handler } from "./get-year"
import * as mongodb from "./mongodb"
import * as utils from "./utils"

jest.mock("./mongodb")
jest.mock("./utils")

const mockConnectToDatabase = mongodb.connectToDatabase as jest.Mock
const mockGetYearStats = mongodb.getYearStats as jest.Mock
const mockCreateApiResponse = utils.createApiResponse as jest.Mock
const mockLogger = utils.logger as any

describe("get-year handler", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLogger.error = jest.fn()
    mockCreateApiResponse.mockImplementation((status, body) => ({
      statusCode: status,
      body: JSON.stringify(body),
    }))
  })

  it("should return the stats for the year", async () => {
    const stats = { year: 2001, yearScore: 42 }
    mockGetYearStats.mockResolvedValueOnce(stats)

    await handler({ pathParameters: { year: "2001" } })

    expect(mockGetYearStats).toHaveBeenCalledWith(2001)
    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, { data: stats })
  })

  it("should return 404 when the year has no stats", async () => {
    mockGetYearStats.mockResolvedValueOnce(null)

    await handler({ pathParameters: { year: "1900" } })

    expect(mockCreateApiResponse).toHaveBeenCalledWith(404, { message: "Year stats not found" })
  })

  it("should return 400 without a query when the year is not a number", async () => {
    await handler({ pathParameters: { year: "abc" } })

    expect(mockConnectToDatabase).not.toHaveBeenCalled()
    expect(mockGetYearStats).not.toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(400, { message: "year must be a number" })
  })

  it("should return 502 when the year is missing", async () => {
    await handler({ pathParameters: {} })

    expect(mockGetYearStats).not.toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, { message: "Could not get year stats" })
  })

  it("should return 502 when the query fails", async () => {
    mockGetYearStats.mockRejectedValueOnce(new Error("db down"))

    await handler({ pathParameters: { year: "2001" } })

    expect(mockLogger.error).toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, { message: "Could not get year stats" })
  })
})
