import mongoose from "mongoose"
import Film from "./mongodb/models/film"
import Director from "./mongodb/models/director"
import Actor from "./mongodb/models/actor"
import YearStats from "./mongodb/models/yearStats"
import TopFilms from "./mongodb/models/topFilms"
import { handler } from "./delete-film"
import { apiEvent, seedActor, seedDirector, seedFilm } from "./integration/fixtures"

jest.mock("./auth", () => ({
  requireAuth:
    (handler: (event: any, userId: string) => Promise<any>) => (event: any) =>
      handler(event, "user1"),
}))

const deleteFilm = (id: unknown) => handler(apiEvent({ pathParameters: { id: String(id) } }))

describe("delete-film", () => {
  const seedTwoFilms = async () => {
    const director = await seedDirector({ totalFilms: 2 })
    const actor = await seedActor({ totalFilms: 2 })
    const cast = [{ actor: actor._id, order: 0 }]
    const film = await seedFilm({ year: 2000, rating: 9, watched: true, directors: [director._id], cast })
    const kept = await seedFilm({ year: 2000, rating: 8, watched: true, directors: [director._id], cast })
    await YearStats.create({ year: 2000, totalFilms: 2 })
    await TopFilms.create({ filmIds: [film._id, kept._id] })
    return { director, actor, film, kept }
  }

  it("should delete the film and remove it from its directors", async () => {
    const { director, film, kept } = await seedTwoFilms()

    const response = await deleteFilm(film._id)

    expect(response.statusCode).toBe(200)
    expect(await Film.findById(film._id)).toBeNull()
    const stored = await Director.findById(director._id).lean()
    expect(stored!.films.map(String)).toEqual([String(kept._id)])
  })

  it("should recalculate the director, year and actor stats", async () => {
    const { director, actor, film } = await seedTwoFilms()

    await deleteFilm(film._id)

    expect(await Director.findById(director._id).lean()).toMatchObject({
      totalFilms: 1,
      totalScore: 8,
    })
    expect(await YearStats.findOne({ year: 2000 }).lean()).toMatchObject({
      totalFilms: 1,
      totalScore: 6,
    })
    expect(await Actor.findById(actor._id).lean()).toMatchObject({ totalFilms: 1, totalScore: 8 })
  })

  it("should remove the film from the top films", async () => {
    const { film, kept } = await seedTwoFilms()

    await deleteFilm(film._id)

    const topFilms = await TopFilms.findOne().lean()
    expect(topFilms!.filmIds.map(String)).toEqual([String(kept._id)])
  })

  it("should return 404 for an unknown film", async () => {
    const response = await deleteFilm(new mongoose.Types.ObjectId())

    expect(response.statusCode).toBe(404)
  })
})
