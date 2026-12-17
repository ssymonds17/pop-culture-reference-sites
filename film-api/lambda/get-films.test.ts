import { handler } from "./get-films"
import * as mongodb from "./mongodb"
import * as utils from "./utils"

jest.mock("./mongodb")
jest.mock("./utils")

const mockConnectToDatabase = mongodb.connectToDatabase as jest.Mock
const mockGetFilms = mongodb.getFilms as jest.Mock
const mockCreateApiResponse = utils.createApiResponse as jest.Mock
const mockLogger = utils.logger as any

const query = (queryStringParameters: Record<string, string>) =>
  handler({ queryStringParameters })

describe("get-films handler", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLogger.error = jest.fn()
    mockCreateApiResponse.mockImplementation((status, body) => ({
      statusCode: status,
      body: JSON.stringify(body),
    }))
    mockGetFilms.mockResolvedValue([])
  })

  it("should get all films when there are no query parameters", async () => {
    await handler({})

    expect(mockGetFilms).toHaveBeenCalledWith({})
  })

  it("should read the true or false flags", async () => {
    await query({ watched: "true", owned: "false", hasReview: "yes" })

    expect(mockGetFilms).toHaveBeenCalledWith({
      watched: true,
      owned: false,
      hasReview: false,
    })
  })

  it("should read the numeric filters as numbers", async () => {
    await query({ minRating: "7", maxRating: "9", year: "2001", yearStart: "1990", yearEnd: "2000" })

    expect(mockGetFilms).toHaveBeenCalledWith({
      minRating: 7,
      maxRating: 9,
      year: 2001,
      yearStart: 1990,
      yearEnd: 2000,
    })
  })

  it("should split the genres on commas and pass the director ID through", async () => {
    await query({ genres: "Drama, Crime ,War", directorId: "director1" })

    expect(mockGetFilms).toHaveBeenCalledWith({
      genres: ["Drama", "Crime", "War"],
      directorId: "director1",
    })
  })

  it("should return the films and their count", async () => {
    const films = [{ title: "Film One" }, { title: "Film Two" }]
    mockGetFilms.mockResolvedValueOnce(films)

    await handler({})

    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, { data: films, count: 2 })
  })

  it.each(["minRating", "maxRating", "year", "yearStart", "yearEnd"])(
    "should return 400 without a query when %s is not a number",
    async (name) => {
      await query({ [name]: "abc" })

      expect(mockConnectToDatabase).not.toHaveBeenCalled()
      expect(mockGetFilms).not.toHaveBeenCalled()
      expect(mockCreateApiResponse).toHaveBeenCalledWith(400, {
        message: `${name} must be a number`,
      })
    },
  )

  it("should return 502 when the query fails", async () => {
    mockGetFilms.mockRejectedValueOnce(new Error("db down"))

    await handler({})

    expect(mockLogger.error).toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, { message: "Could not get films" })
  })
})
