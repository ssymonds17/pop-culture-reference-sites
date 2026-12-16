import { handler } from "./get-years"
import * as mongodb from "./mongodb"
import * as utils from "./utils"

jest.mock("./mongodb")
jest.mock("./utils")

const mockGetYears = mongodb.getYears as jest.Mock
const mockCreateApiResponse = utils.createApiResponse as jest.Mock
const mockLogger = utils.logger as any

describe("get-years handler", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLogger.error = jest.fn()
    mockCreateApiResponse.mockImplementation((status, body) => ({
      statusCode: status,
      body: JSON.stringify(body),
    }))
  })

  it("should return the years and their count", async () => {
    const years = [{ year: 2001 }, { year: 2002 }]
    mockGetYears.mockResolvedValueOnce(years)

    await handler({})

    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, { data: years, count: 2 })
  })

  it("should return 502 when the query fails", async () => {
    mockGetYears.mockRejectedValueOnce(new Error("db down"))

    await handler({})

    expect(mockLogger.error).toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, { message: "Could not get years" })
  })
})
