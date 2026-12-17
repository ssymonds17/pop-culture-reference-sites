import axios from "axios"
import * as utils from "./utils"

jest.mock("axios")
jest.mock("./utils")

// The handler reads the key when the module loads, so it must be set before requiring it.
process.env.TMDB_API_KEY = "test-key"
const { handler } = require("./search-tmdb") as typeof import("./search-tmdb")

const mockAxiosGet = axios.get as jest.Mock
const mockCreateApiResponse = utils.createApiResponse as jest.Mock
const mockLogger = utils.logger as any

const searchUrl = "https://api.themoviedb.org/3/search/movie"

describe("search-tmdb handler", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLogger.error = jest.fn()
    mockCreateApiResponse.mockImplementation((status, body) => ({
      statusCode: status,
      body: JSON.stringify(body),
    }))
    mockAxiosGet.mockResolvedValue({ data: { results: [] } })
  })

  it("should search TMDb with the query and no year when none is given", async () => {
    await handler({ queryStringParameters: { query: "heat" } })

    expect(mockAxiosGet).toHaveBeenCalledWith(searchUrl, {
      params: { api_key: "test-key", query: "heat" },
    })
  })

  it("should send the year when it is given", async () => {
    await handler({ queryStringParameters: { query: "heat", year: "1995" } })

    expect(mockAxiosGet).toHaveBeenCalledWith(searchUrl, {
      params: { api_key: "test-key", query: "heat", year: "1995" },
    })
  })

  it("should map the results and return them with their count", async () => {
    mockAxiosGet.mockResolvedValueOnce({
      data: {
        results: [
          { id: 949, title: "Heat", release_date: "1995-12-15", poster_path: "/heat.jpg", overview: "A heist" },
          { id: 1, title: "Heat (unreleased)" },
        ],
      },
    })

    await handler({ queryStringParameters: { query: "heat" } })

    expect(mockCreateApiResponse).toHaveBeenCalledWith(200, {
      data: [
        { tmdbId: "949", title: "Heat", year: 1995, posterPath: "/heat.jpg", overview: "A heist" },
        { tmdbId: "1", title: "Heat (unreleased)", year: null, posterPath: undefined, overview: undefined },
      ],
      count: 2,
    })
  })

  it("should return 400 without a search when the query is missing", async () => {
    await handler({ queryStringParameters: {} })

    expect(mockAxiosGet).not.toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(400, { message: "Query parameter is required" })
  })

  it("should return 502 when TMDb fails", async () => {
    mockAxiosGet.mockRejectedValueOnce(new Error("TMDb down"))

    await handler({ queryStringParameters: { query: "heat" } })

    expect(mockLogger.error).toHaveBeenCalled()
    expect(mockCreateApiResponse).toHaveBeenCalledWith(502, { message: "Could not search TMDB" })
  })

  it("should return 502 without a search when TMDB_API_KEY is not set", async () => {
    const key = process.env.TMDB_API_KEY
    delete process.env.TMDB_API_KEY

    try {
      let isolated: any
      jest.isolateModules(() => {
        isolated = {
          handler: require("./search-tmdb").handler,
          axiosGet: require("axios").get,
          createApiResponse: require("./utils").createApiResponse,
        }
      })

      await isolated.handler({ queryStringParameters: { query: "heat" } })

      expect(isolated.axiosGet).not.toHaveBeenCalled()
      expect(isolated.createApiResponse).toHaveBeenCalledWith(502, { message: "Could not search TMDB" })
    } finally {
      process.env.TMDB_API_KEY = key
    }
  })
})
