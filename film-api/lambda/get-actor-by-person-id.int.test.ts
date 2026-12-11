import { handler } from "./get-actor-by-person-id"
import { apiEvent, parseBody, seedActor, seedFilm } from "./integration/fixtures"

const getActor = (tmdbPersonId: string) =>
  handler(apiEvent({ pathParameters: { tmdbPersonId } }))

describe("get-actor-by-person-id", () => {
  it("should return each film with the actor's highest stored tier and no cast", async () => {
    const actor = await seedActor({ tmdbPersonId: "500" })
    const other = await seedActor()
    await seedFilm({
      title: "Two roles",
      year: 2001,
      cast: [
        { actor: actor._id, order: 0, tier: "minor" },
        { actor: other._id, order: 1, tier: "lead" },
        { actor: actor._id, order: 2, tier: "major" },
      ],
    })
    await seedFilm({ title: "No tier", year: 2000, cast: [{ actor: actor._id, order: 0 }] })

    const response = await getActor("500")

    expect(response.statusCode).toBe(200)
    const { films } = parseBody(response).data
    expect(films.map((film: any) => [film.title, film.tier])).toEqual([
      ["Two roles", "major"],
      ["No tier", undefined],
    ])
    films.forEach((film: any) => expect(film).not.toHaveProperty("cast"))
  })

  it("should return 404 for an unknown actor", async () => {
    const response = await getActor("unknown")

    expect(response.statusCode).toBe(404)
  })
})
