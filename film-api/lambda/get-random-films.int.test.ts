import Film from "./mongodb/models/film"
import { handler } from "./get-random-films"
import { apiEvent, parseBody, seedActor, seedDirector, seedFilm } from "./integration/fixtures"

const getRandomFilms = async (queryStringParameters?: Record<string, string>) => {
  const response = await handler(apiEvent({ queryStringParameters }))
  expect(response.statusCode).toBe(200)
  return parseBody(response).data as any[]
}

const titles = (films: any[]) => films.map((film) => film.title).sort()

const seedOwnedFilms = (count: number) =>
  Film.insertMany(
    Array.from({ length: count }, (_, index) => ({
      title: `Owned ${index}`,
      year: 2000,
      tmdbId: `owned-${index}`,
      owned: true,
    })),
  )

describe("get-random-films", () => {
  it("should return only owned films", async () => {
    await seedFilm({ title: "Owned", owned: true })
    await seedFilm({ title: "Not owned", owned: false })

    expect(titles(await getRandomFilms())).toEqual(["Owned"])
  })

  it.each([
    [{ watched: "true" }, ["Watched"]],
    [{ watched: "false" }, ["Old", "Romance"]],
    [{ yearStart: "1995", yearEnd: "2005" }, ["Romance", "Watched"]],
    [{ genres: "Drama,Romance" }, ["Romance", "Watched"]],
  ])("should filter on %o", async (params, expected) => {
    await seedFilm({ title: "Watched", owned: true, watched: true, year: 2000, genres: ["Drama"] })
    await seedFilm({ title: "Old", owned: true, watched: false, year: 1980, genres: ["Horror"] })
    await seedFilm({ title: "Romance", owned: true, watched: false, year: 2005, genres: ["Romance"] })

    expect(titles(await getRandomFilms(params))).toEqual(expected)
  })

  it.each([
    ["no count", undefined, 5],
    ["count 0", "0", 1],
    ["count 3", "3", 3],
    ["count 1000", "1000", 100],
  ])("should return for %s %i films", async (_label, count, expected) => {
    await seedOwnedFilms(101)

    const films = await getRandomFilms(count === undefined ? undefined : { count })

    expect(films).toHaveLength(expected)
  })

  it("should leave out the detail fields and join the directors", async () => {
    const director = await seedDirector({ displayName: "Jane Doe" })
    const actor = await seedActor()
    await seedFilm({
      owned: true,
      directors: [director._id],
      cast: [{ actor: actor._id, order: 0 }],
      productionCompanies: [{ tmdbId: "1", name: "Studio" }],
      tmdbCollection: { tmdbId: "2", name: "Saga" },
    })

    const [film] = await getRandomFilms()

    expect(film).not.toHaveProperty("cast")
    expect(film).not.toHaveProperty("productionCompanies")
    expect(film).not.toHaveProperty("tmdbCollection")
    expect(film.directors).toEqual([expect.objectContaining({ displayName: "Jane Doe" })])
  })
})
