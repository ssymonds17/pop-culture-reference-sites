import axios from "axios"
import Film from "./mongodb/models/film"
import Director from "./mongodb/models/director"
import Actor from "./mongodb/models/actor"
import YearStats from "./mongodb/models/yearStats"
import TopFilms from "./mongodb/models/topFilms"
import { apiEvent, parseBody, seedActor, seedFilm } from "./integration/fixtures"

jest.mock("axios")
jest.mock("./auth", () => ({
  requireAuth:
    (handler: (event: any, userId: string) => Promise<any>) => (event: any) =>
      handler(event, "user1"),
}))

// The handler reads the key when the module loads, so it must be set before requiring it.
process.env.TMDB_API_KEY = "test-key"
const { handler } = require("./create-film") as typeof import("./create-film")

const mockAxiosGet = axios.get as jest.Mock

const tmdbFilm = {
  id: 550,
  title: "Fight Club",
  release_date: "1999-10-15",
  genres: [{ id: 18, name: "Drama" }],
  external_ids: { imdb_id: "tt0137523" },
  credits: {
    cast: [
      { id: 1001, name: "Edward Norton", character: "Narrator", order: 0 },
      { id: 1002, name: "Zoë Bell", character: "Stunt", order: 1 },
    ],
    crew: [{ id: 7467, name: "David Fincher", job: "Director" }],
  },
  production_companies: [{ id: 711, name: "Fox 2000 Pictures", origin_country: "US" }],
  belongs_to_collection: null,
}

const externalIdCalls = () =>
  mockAxiosGet.mock.calls
    .map(([url]) => url as string)
    .filter((url) => url.endsWith("/external_ids"))

describe("create-film", () => {
  beforeEach(() => {
    mockAxiosGet.mockReset()
    mockAxiosGet.mockImplementation(async (url: string) =>
      url.endsWith("/movie/550") ? { data: tmdbFilm } : { data: { imdb_id: "nm0000001" } },
    )
  })

  describe("from a TMDb ID", () => {
    it("should store the film with its search title, cast and companies", async () => {
      const response = await handler(apiEvent({ body: { tmdbId: "550" } }))

      expect(response.statusCode).toBe(201)
      const film = await Film.findOne({ tmdbId: "550" }).lean()
      expect(film).toMatchObject({
        title: "Fight Club",
        searchTitle: "fight club",
        year: 1999,
        productionCompanies: [{ tmdbId: "711", name: "Fox 2000 Pictures", originCountry: "US" }],
      })
      expect(film!.cast).toHaveLength(2)
    })

    it("should create each director with the film and its stats", async () => {
      await handler(apiEvent({ body: { tmdbId: "550" } }))

      const film = await Film.findOne({ tmdbId: "550" })
      const director = await Director.findOne({ tmdbPersonId: "7467" }).lean()
      expect(director).toMatchObject({ displayName: "David Fincher", totalFilms: 1 })
      expect(director!.films.map(String)).toEqual([String(film!._id)])
    })

    it("should create each credited actor with a folded name and stats", async () => {
      await handler(apiEvent({ body: { tmdbId: "550" } }))

      const actor = await Actor.findOne({ tmdbPersonId: "1002" }).lean()
      expect(actor).toMatchObject({ name: "zoe bell", displayName: "Zoë Bell", totalFilms: 1 })
    })

    it("should create the year stats for the release year", async () => {
      await handler(apiEvent({ body: { tmdbId: "550" } }))

      const yearStats = await YearStats.findOne({ year: 1999 }).lean()
      expect(yearStats).toMatchObject({ totalFilms: 1, watchedFilms: 0 })
    })

    it("should look up IMDb IDs only for people with no IMDb ID field", async () => {
      await seedActor({ tmdbPersonId: "1001", displayName: "Edward Norton", imdbPersonId: null })

      await handler(apiEvent({ body: { tmdbId: "550" } }))

      expect(externalIdCalls().sort()).toEqual([
        "https://api.themoviedb.org/3/person/1002/external_ids",
        "https://api.themoviedb.org/3/person/7467/external_ids",
      ])
    })

    it("should return 409 and add no film when the film exists", async () => {
      await handler(apiEvent({ body: { tmdbId: "550" } }))

      const response = await handler(apiEvent({ body: { tmdbId: "550" } }))

      expect(response.statusCode).toBe(409)
      expect(parseBody(response)).toMatchObject({ title: "Fight Club" })
      expect(await Film.countDocuments({ tmdbId: "550" })).toBe(1)
    })
  })

  describe("from full film data", () => {
    it("should put a film rated 9 at the bottom of the 9 tier", async () => {
      const ten = await seedFilm({ rating: 10, watched: true })
      const nine = await seedFilm({ rating: 9, watched: true })
      const eight = await seedFilm({ rating: 8, watched: true })
      await TopFilms.create({ filmIds: [ten._id, nine._id, eight._id] })

      const response = await handler(
        apiEvent({
          body: { title: "New Nine", year: 2001, tmdbId: "9999", rating: 9, watched: true },
        }),
      )

      expect(response.statusCode).toBe(201)
      const { id } = parseBody(response)
      const topFilms = await TopFilms.findOne().lean()
      expect(topFilms!.filmIds.map(String)).toEqual([
        String(ten._id),
        String(nine._id),
        id,
        String(eight._id),
      ])
    })
  })
})
