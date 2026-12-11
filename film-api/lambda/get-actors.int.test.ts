import { handler } from "./get-actors"
import { apiEvent, parseBody, seedActor } from "./integration/fixtures"

const getActorNames = async (sortBy?: string) => {
  const response = await handler(
    apiEvent({ queryStringParameters: sortBy ? { sortBy } : undefined }),
  )
  expect(response.statusCode).toBe(200)
  return parseBody(response).data.map((actor: any) => actor.displayName)
}

describe("get-actors", () => {
  beforeEach(async () => {
    await seedActor({ displayName: "A", totalPoints: 30, seenFilms: 2, totalFilms: 5, averageRating: 7 })
    await seedActor({ displayName: "B", totalPoints: 20, seenFilms: 4, totalFilms: 4, averageRating: 8 })
    await seedActor({ displayName: "C", totalPoints: 10, seenFilms: 1, totalFilms: 6, averageRating: 10 })
    await seedActor({ displayName: "No films", totalFilms: 0 })
  })

  it("should sort by total points by default and leave out actors with no films", async () => {
    expect(await getActorNames()).toEqual(["A", "B", "C"])
  })

  it.each([
    ["seenFilms", ["B", "A", "C"]],
    ["totalFilms", ["C", "A", "B"]],
    ["averageRating", ["B", "A"]],
  ])("should sort by %s", async (sortBy, expected) => {
    expect(await getActorNames(sortBy)).toEqual(expected)
  })
})
