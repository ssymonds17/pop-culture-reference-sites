import { handler } from "./update-year-stats"
import { requireAuth } from "./auth"
import * as mongodb from "./mongodb"
import * as utils from "./utils"

jest.mock("./mongodb")
jest.mock("./utils")
jest.mock("./auth", () => ({
  requireAuth: jest.fn(
    (handler: (event: any, userId: string) => Promise<any>) => (event: any) =>
      handler(event, "user1"),
  ),
}))

const authWrappedHandler = (requireAuth as jest.Mock).mock.results[0]?.value
const mockConnectToDatabase = mongodb.connectToDatabase as jest.Mock
const mockUpdateYearStats = mongodb.updateYearStats as jest.Mock
const mockCreateApiResponse = utils.createApiResponse as jest.Mock
const mockLogger = utils.logger as any

describe("update-year-stats handler", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLogger.error = jest.fn()
    mockCreateApiResponse.mockImplementation((status, body) => ({
      statusCode: status,
      body: JSON.stringify(body),
    }))
    mockConnectToDatabase.mockResolvedValue(undefined)
  })

  it("should require authentication", () => {
    expect(handler).toBe(authWrappedHandler)
  })

  it("should update the stats for the year and return the new score", async () => {
    mockUpdateYearStats.mockResolvedValueOnce({ year: 2001, yearScore: 42 })

    await handler({ pathParameters: { year: "2001" } })

    expect(mockUpdateYearStats).toHaveBeenCalledWith(2001)
    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, {
      year: 2001,
      yearScore: 42,
      message: "Successfully updated year stats",
    })
  })

  it("should return 400 without an update when the year is not a number", async () => {
    await handler({ pathParameters: { year: "abc" } })

    expect(mockUpdateYearStats).not.toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(400, {
      message: "year must be a number",
    })
  })

  it("should return 502 when the year is missing", async () => {
    await handler({ pathParameters: {} })

    expect(mockUpdateYearStats).not.toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, {
      message: "Could not update year stats",
    })
  })

  it("should return 502 when the update fails", async () => {
    mockUpdateYearStats.mockRejectedValueOnce(new Error("db down"))

    await handler({ pathParameters: { year: "2001" } })

    expect(mockLogger.error).toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, {
      message: "Could not update year stats",
    })
  })
})
