import TopFilms from "./mongodb/models/topFilms"
import { handler } from "./update-top-films"
import { handler as getTopFilms } from "./get-top-films"
import { apiEvent, parseBody, seedDirector, seedFilm } from "./integration/fixtures"

jest.mock("./auth", () => ({
  requireAuth:
    (handler: (event: any, userId: string) => Promise<any>) => (event: any) =>
      handler(event, "user1"),
}))

const updateTopFilms = (filmIds: unknown[]) =>
  handler(apiEvent({ body: { filmIds: filmIds.map(String) } }))

const storedOrder = async () => {
  const topFilms = await TopFilms.findOne().lean()
  return topFilms!.filmIds.map(String)
}

describe("update-top-films", () => {
  const seedEligible = async () => {
    const director = await seedDirector({ displayName: "Jane Doe" })
    const ten = await seedFilm({ title: "Ten", rating: 10, watched: true, directors: [director._id] })
    const nineA = await seedFilm({ title: "Nine A", rating: 9, watched: true })
    const nineB = await seedFilm({ title: "Nine B", rating: 9, watched: true })
    const eight = await seedFilm({ title: "Eight", rating: 8, watched: true })
    const seven = await seedFilm({ title: "Seven", rating: 7, watched: true })
    const original = [ten._id, nineA._id, nineB._id, eight._id]
    await TopFilms.create({ filmIds: original })
    return { ten, nineA, nineB, eight, seven, original: original.map(String) }
  }

  it("should store a valid order that get-top-films then returns ranked", async () => {
    const { ten, nineA, nineB, eight } = await seedEligible()

    const response = await updateTopFilms([ten._id, nineB._id, nineA._id, eight._id])

    expect(response.statusCode).toBe(200)
    const { films, total } = parseBody(await getTopFilms())
    expect(total).toBe(4)
    expect(films.map((film: any) => [film.rank, film.title])).toEqual([
      [1, "Ten"],
      [2, "Nine B"],
      [3, "Nine A"],
      [4, "Eight"],
    ])
    expect(films[0].directors).toEqual([expect.objectContaining({ displayName: "Jane Doe" })])
  })

  it("should return 400 and keep the order when an eligible film is left out", async () => {
    const { ten, nineA, nineB, original } = await seedEligible()

    const response = await updateTopFilms([ten._id, nineA._id, nineB._id])

    expect(response.statusCode).toBe(400)
    expect(parseBody(response).message).toMatch(/count mismatch/)
    expect(await storedOrder()).toEqual(original)
  })

  it("should return 400 and keep the order for a film rated 7", async () => {
    const { ten, nineA, nineB, seven, original } = await seedEligible()

    const response = await updateTopFilms([ten._id, nineA._id, nineB._id, seven._id])

    expect(response.statusCode).toBe(400)
    expect(parseBody(response).message).toMatch(/not eligible/)
    expect(await storedOrder()).toEqual(original)
  })

  it("should return 400 and keep the order when a 9 is above a 10", async () => {
    const { ten, nineA, nineB, eight, original } = await seedEligible()

    const response = await updateTopFilms([nineA._id, ten._id, nineB._id, eight._id])

    expect(response.statusCode).toBe(400)
    expect(parseBody(response).message).toMatch(/Tier ordering violated/)
    expect(await storedOrder()).toEqual(original)
  })
})

describe("get-top-films", () => {
  it("should return no films when there is no list", async () => {
    const response = await getTopFilms()

    expect(response.statusCode).toBe(200)
    expect(parseBody(response)).toMatchObject({ films: [], total: 0 })
  })
})
