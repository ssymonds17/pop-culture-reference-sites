import YearStats from "./mongodb/models/yearStats"
import { handler } from "./update-year-stats"
import { handler as getYears } from "./get-years"
import { handler as getYear } from "./get-year"
import { apiEvent, parseBody, seedFilm } from "./integration/fixtures"

jest.mock("./auth", () => ({
  requireAuth:
    (handler: (event: any, userId: string) => Promise<any>) => (event: any) =>
      handler(event, "user1"),
}))

const updateYearStats = (year: number) =>
  handler(apiEvent({ pathParameters: { year: String(year) } }))

describe("update-year-stats", () => {
  it("should store the score of the year as the formula gives", async () => {
    await seedFilm({ year: 2000, rating: 10, watched: true })
    await seedFilm({ year: 2000, rating: 8, watched: true })
    await seedFilm({ year: 2000, rating: 6, watched: true })
    await seedFilm({ year: 2000, rating: 4, watched: true })

    const response = await updateYearStats(2000)

    expect(response.statusCode).toBe(200)
    // Points 15, 6, 1, 0 from the best film down, decayed by rank: 15 + 6 × 0.9 + 1 × 0.81 + 0.
    expect(await YearStats.findOne({ year: 2000 }).lean()).toMatchObject({
      totalScore: 22,
      filmsRated6Plus: 3,
      percentRated6Plus: 75,
      yearScore: expect.closeTo(21.21),
    })
  })

  it("should count unwatched and unrated films in the totals and genres only", async () => {
    await seedFilm({ year: 2000, rating: 9, watched: true, genres: ["Drama"] })
    await seedFilm({ year: 2000, watched: false, genres: ["Drama", "Horror"] })
    await seedFilm({ year: 2000, watched: true, genres: ["Drama"] })

    await updateYearStats(2000)

    const yearStats = await YearStats.findOne({ year: 2000 }).lean()
    expect(yearStats).toMatchObject({
      totalFilms: 3,
      watchedFilms: 1,
      totalScore: 10,
      percentRated6Plus: 100,
      yearScore: 10,
    })
    expect(yearStats!.topGenres.map(({ genre, count }) => ({ genre, count }))).toEqual([
      { genre: "Drama", count: 3 },
      { genre: "Horror", count: 1 },
    ])
  })
})

describe("get-years", () => {
  it("should return the years by year score, highest first", async () => {
    await seedFilm({ year: 1990, rating: 7, watched: true })
    await seedFilm({ year: 2000, rating: 10, watched: true })
    await seedFilm({ year: 2010, rating: 8, watched: true })
    for (const year of [1990, 2000, 2010]) {
      await updateYearStats(year)
    }

    const response = await getYears({})

    expect(response.statusCode).toBe(200)
    expect(parseBody(response).data.map((stats: any) => stats.year)).toEqual([2000, 2010, 1990])
  })
})

describe("get-year", () => {
  it("should return 404 for a year with no stats", async () => {
    const response = await getYear(apiEvent({ pathParameters: { year: "1900" } }))

    expect(response.statusCode).toBe(404)
  })
})
