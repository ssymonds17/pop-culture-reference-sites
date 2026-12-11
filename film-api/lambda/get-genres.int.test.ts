import { handler } from "./get-genres"
import { parseBody, seedFilm } from "./integration/fixtures"

describe("get-genres", () => {
  it("should return each genre once, sorted", async () => {
    await seedFilm({ genres: ["Drama", "Comedy"] })
    await seedFilm({ genres: ["Action", "Drama"] })
    await seedFilm({ genres: [] })

    const response = await handler()

    expect(response.statusCode).toBe(200)
    expect(parseBody(response).data).toEqual(["Action", "Comedy", "Drama"])
  })
})
