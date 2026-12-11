import { handler } from "./get-films"
import { apiEvent, parseBody, seedActor, seedDirector, seedFilm } from "./integration/fixtures"

const getFilms = async (queryStringParameters?: Record<string, string>) => {
  const response = await handler(apiEvent({ queryStringParameters }))
  expect(response.statusCode).toBe(200)
  return parseBody(response).data as any[]
}

const titles = (films: any[]) => films.map((film) => film.title).sort()

describe("get-films", () => {
  it("should return only the films between minRating and maxRating", async () => {
    await seedFilm({ title: "Six", rating: 6, watched: true })
    await seedFilm({ title: "Seven", rating: 7, watched: true })
    await seedFilm({ title: "Eight", rating: 8, watched: true })
    await seedFilm({ title: "Nine", rating: 9, watched: true })

    const films = await getFilms({ minRating: "7", maxRating: "8" })

    expect(titles(films)).toEqual(["Eight", "Seven"])
  })

  it("should return the year range, which takes precedence over year", async () => {
    await seedFilm({ title: "1990", year: 1990 })
    await seedFilm({ title: "1995", year: 1995 })
    await seedFilm({ title: "2000", year: 2000 })
    await seedFilm({ title: "2005", year: 2005 })

    const films = await getFilms({ year: "2005", yearStart: "1995", yearEnd: "2000" })

    expect(titles(films)).toEqual(["1995", "2000"])
  })

  it("should return the films of a single year", async () => {
    await seedFilm({ title: "1995", year: 1995 })
    await seedFilm({ title: "2000", year: 2000 })

    const films = await getFilms({ year: "1995" })

    expect(titles(films)).toEqual(["1995"])
  })

  it("should return the films with any of the given genres", async () => {
    await seedFilm({ title: "Drama", genres: ["Drama"] })
    await seedFilm({ title: "Comedy", genres: ["Comedy", "Romance"] })
    await seedFilm({ title: "Horror", genres: ["Horror"] })

    const films = await getFilms({ genres: "Drama, Comedy" })

    expect(titles(films)).toEqual(["Comedy", "Drama"])
  })

  it("should return only the films of the given director", async () => {
    const director = await seedDirector()
    await seedFilm({ title: "Theirs", directors: [director._id] })
    await seedFilm({ title: "Other" })

    const films = await getFilms({ directorId: String(director._id) })

    expect(titles(films)).toEqual(["Theirs"])
  })

  it.each([
    ["watched", "true", ["Watched owned"]],
    ["watched", "false", ["Unwatched"]],
    ["owned", "true", ["Watched owned"]],
    ["owned", "false", ["Unwatched"]],
  ])("should filter on %s=%s", async (param, value, expected) => {
    await seedFilm({ title: "Watched owned", watched: true, rating: 7, owned: true })
    await seedFilm({ title: "Unwatched", watched: false, owned: false })

    const films = await getFilms({ [param]: value })

    expect(titles(films)).toEqual(expected)
  })

  describe("hasReview", () => {
    beforeEach(async () => {
      await seedFilm({ title: "Reviewed", review: "Great" })
      await seedFilm({ title: "Missing" })
      await seedFilm({ title: "Null", review: null as unknown as string })
      await seedFilm({ title: "Empty", review: "" })
    })

    it("should return only the films with a review when true", async () => {
      const films = await getFilms({ hasReview: "true" })

      expect(titles(films)).toEqual(["Reviewed"])
    })

    it("should return the films with a missing, null or empty review when false", async () => {
      const films = await getFilms({ hasReview: "false" })

      expect(titles(films)).toEqual(["Empty", "Missing", "Null"])
    })
  })

  it("should sort by rating, then year descending, then title", async () => {
    await seedFilm({ title: "B", rating: 8, year: 2000, watched: true })
    await seedFilm({ title: "A", rating: 8, year: 2000, watched: true })
    await seedFilm({ title: "Newer", rating: 8, year: 2010, watched: true })
    await seedFilm({ title: "Best", rating: 10, year: 1990, watched: true })

    const films = await getFilms()

    expect(films.map((film) => film.title)).toEqual(["Best", "Newer", "A", "B"])
  })

  it("should leave out the detail fields and populate the directors", async () => {
    const director = await seedDirector({ displayName: "Jane Doe" })
    const actor = await seedActor()
    await seedFilm({
      directors: [director._id],
      cast: [{ actor: actor._id, order: 0 }],
      productionCompanies: [{ tmdbId: "1", name: "Studio" }],
      tmdbCollection: { tmdbId: "2", name: "Saga" },
    })

    const [film] = await getFilms()

    expect(film).not.toHaveProperty("cast")
    expect(film).not.toHaveProperty("productionCompanies")
    expect(film).not.toHaveProperty("tmdbCollection")
    expect(film.directors).toEqual([expect.objectContaining({ displayName: "Jane Doe" })])
  })
})
