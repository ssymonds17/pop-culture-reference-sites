import { handler } from "./get-directors"
import { apiEvent, parseBody, seedDirector } from "./integration/fixtures"

const getDirectorNames = async (sortBy?: string) => {
  const response = await handler(
    apiEvent({ queryStringParameters: sortBy ? { sortBy } : undefined }),
  )
  expect(response.statusCode).toBe(200)
  return parseBody(response).data.map((director: any) => director.displayName)
}

describe("get-directors", () => {
  beforeEach(async () => {
    await seedDirector({ displayName: "A", totalPoints: 30, seenFilms: 2, totalFilms: 5, averageRating: 7 })
    await seedDirector({ displayName: "B", totalPoints: 20, seenFilms: 4, totalFilms: 4, averageRating: 8 })
    await seedDirector({ displayName: "C", totalPoints: 10, seenFilms: 1, totalFilms: 6, averageRating: 10 })
  })

  it.each([
    [undefined, ["A", "B", "C"]],
    ["seenFilms", ["B", "A", "C"]],
    ["totalFilms", ["C", "A", "B"]],
    ["averageRating", ["B", "A"]],
  ])("should sort by %s", async (sortBy, expected) => {
    expect(await getDirectorNames(sortBy)).toEqual(expected)
  })
})
