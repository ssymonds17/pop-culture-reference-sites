import { handler } from "./get-genres"
import * as mongodb from "./mongodb"
import * as utils from "./utils"

jest.mock("./mongodb")
jest.mock("./utils")

const mockGetUniqueGenres = mongodb.getUniqueGenres as jest.Mock
const mockCreateApiResponse = utils.createApiResponse as jest.Mock
const mockLogger = utils.logger as any

describe("get-genres handler", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLogger.error = jest.fn()
    mockCreateApiResponse.mockImplementation((status, body) => ({
      statusCode: status,
      body: JSON.stringify(body),
    }))
  })

  it("should return the genres and their count", async () => {
    mockGetUniqueGenres.mockResolvedValueOnce(["Drama", "War"])

    await handler()

    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, { data: ["Drama", "War"], count: 2 })
  })

  it("should return 502 when the query fails", async () => {
    mockGetUniqueGenres.mockRejectedValueOnce(new Error("db down"))

    await handler()

    expect(mockLogger.error).toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, { message: "Could not get genres" })
  })
})
