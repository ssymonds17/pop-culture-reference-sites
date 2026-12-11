import { handler } from "./search"
import { apiEvent, parseBody, seedActor, seedDirector, seedFilm } from "./integration/fixtures"

const search = async (searchString: string, itemType?: string) => {
  const response = await handler(
    apiEvent({ queryStringParameters: { searchString, ...(itemType && { itemType }) } }),
  )
  expect(response.statusCode).toBe(200)
  return parseBody(response).data.map((item: any) => [item.type, item.title ?? item.displayName])
}

describe("search", () => {
  beforeEach(async () => {
    await seedFilm({ title: "Amélie" })
    await seedDirector({ displayName: "Luis Buñuel" })
    await seedDirector({ displayName: "Amelie Director" })
    await seedActor({ displayName: "Amélie Actor", totalFilms: 1 })
    await seedActor({ displayName: "Amelie No Films", totalFilms: 0 })
  })

  it("should find a film by its title without accents", async () => {
    expect(await search("amelie", "film")).toEqual([["film", "Amélie"]])
  })

  it("should find a director by a name without accents", async () => {
    expect(await search("bunuel", "director")).toEqual([["director", "Luis Buñuel"]])
  })

  it("should return only directors for the director item type", async () => {
    expect(await search("amelie", "director")).toEqual([["director", "Amelie Director"]])
  })

  it("should return films and directors but no actors with no item type", async () => {
    expect(await search("amelie")).toEqual([
      ["film", "Amélie"],
      ["director", "Amelie Director"],
    ])
  })

  it("should return only actors with films for the actor item type", async () => {
    expect(await search("amelie", "actor")).toEqual([["actor", "Amélie Actor"]])
  })
})
