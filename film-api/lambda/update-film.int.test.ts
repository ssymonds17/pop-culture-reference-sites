import mongoose from "mongoose"
import Film from "./mongodb/models/film"
import Director from "./mongodb/models/director"
import Actor from "./mongodb/models/actor"
import YearStats from "./mongodb/models/yearStats"
import TopFilms from "./mongodb/models/topFilms"
import { TIER_POINTS } from "./mongodb/services/actors"
import { handler } from "./update-film"
import { apiEvent, seedActor, seedDirector, seedFilm } from "./integration/fixtures"

jest.mock("./auth", () => ({
  requireAuth:
    (handler: (event: any, userId: string) => Promise<any>) => (event: any) =>
      handler(event, "user1"),
}))

const updateFilm = (id: unknown, body: unknown) =>
  handler(apiEvent({ pathParameters: { id: String(id) }, body }))

const seedCastedFilm = async (overrides: Record<string, unknown> = {}) => {
  const director = await seedDirector()
  const actor = await seedActor()
  const film = await seedFilm({
    year: 2000,
    directors: [director._id],
    cast: [{ actor: actor._id, order: 0 }],
    ...overrides,
  })
  return { director, actor, film }
}

describe("update-film", () => {
  it("should mark an unwatched film as watched and recalculate the stats", async () => {
    const { director, actor, film } = await seedCastedFilm()

    const response = await updateFilm(film._id, { rating: 9 })

    expect(response.statusCode).toBe(200)
    expect(await Film.findById(film._id).lean()).toMatchObject({ rating: 9, watched: true })
    expect(await Director.findById(director._id).lean()).toMatchObject({
      seenFilms: 1,
      totalPoints: 10,
    })
    expect(await YearStats.findOne({ year: 2000 }).lean()).toMatchObject({
      watchedFilms: 1,
      totalScore: 10,
    })
    expect(await Actor.findById(actor._id).lean()).toMatchObject({
      seenFilms: 1,
      totalPoints: 10 * TIER_POINTS.supporting,
    })
  })

  it("should clear a null rating, remove the film from the top films and recalculate", async () => {
    const { director, actor, film } = await seedCastedFilm({ rating: 9, watched: true })
    await TopFilms.create({ filmIds: [film._id] })
    await Director.updateOne({ _id: director._id }, { seenFilms: 1, totalPoints: 10 })
    await Actor.updateOne({ _id: actor._id }, { seenFilms: 1, totalPoints: 4 })

    const response = await updateFilm(film._id, { rating: null })

    expect(response.statusCode).toBe(200)
    const stored = await Film.findById(film._id).lean()
    expect(stored).not.toHaveProperty("rating")
    expect(stored!.watched).toBe(false)
    expect((await TopFilms.findOne().lean())!.filmIds).toEqual([])
    expect(await Director.findById(director._id).lean()).toMatchObject({
      seenFilms: 0,
      totalPoints: 0,
    })
    expect(await YearStats.findOne({ year: 2000 }).lean()).toMatchObject({ watchedFilms: 0 })
    expect(await Actor.findById(actor._id).lean()).toMatchObject({ seenFilms: 0, totalPoints: 0 })
  })

  it("should move a film from the 8 tier to the bottom of the 10 tier", async () => {
    const ten = await seedFilm({ rating: 10, watched: true })
    const nine = await seedFilm({ rating: 9, watched: true })
    const { film } = await seedCastedFilm({ rating: 8, watched: true })
    const otherEight = await seedFilm({ rating: 8, watched: true })
    await TopFilms.create({ filmIds: [ten._id, nine._id, film._id, otherEight._id] })

    await updateFilm(film._id, { rating: 10 })

    const topFilms = await TopFilms.findOne().lean()
    expect(topFilms!.filmIds.map(String)).toEqual(
      [ten._id, film._id, nine._id, otherEight._id].map(String),
    )
  })

  it("should set the tier on each role of an actor and weight their points", async () => {
    const actor = await seedActor()
    const other = await seedActor()
    const film = await seedFilm({
      rating: 10,
      watched: true,
      cast: [
        { actor: actor._id, order: 0, character: "One" },
        { actor: other._id, order: 1 },
        { actor: actor._id, order: 2, character: "Two" },
      ],
    })

    const response = await updateFilm(film._id, { castTiers: { [String(actor._id)]: "major" } })

    expect(response.statusCode).toBe(200)
    const stored = await Film.findById(film._id).lean()
    expect(stored!.cast!.map((member) => member.tier)).toEqual(["major", undefined, "major"])
    expect(await Actor.findById(actor._id).lean()).toMatchObject({
      totalPoints: 15 * TIER_POINTS.major,
    })
  })

  it("should return 502 and change nothing for a tier of an actor not in the cast", async () => {
    const { actor, film } = await seedCastedFilm({ rating: 9, watched: true })
    const outsider = new mongoose.Types.ObjectId()

    const response = await updateFilm(film._id, {
      rating: 7,
      castTiers: { [String(actor._id)]: "lead", [String(outsider)]: "lead" },
    })

    expect(response.statusCode).toBe(502)
    const stored = await Film.findById(film._id).lean()
    expect(stored).toMatchObject({ rating: 9 })
    expect(stored!.cast![0]).not.toHaveProperty("tier")
    expect(await Actor.findById(actor._id).lean()).toMatchObject({ totalPoints: 0 })
    expect(await YearStats.countDocuments()).toBe(0)
  })
})
