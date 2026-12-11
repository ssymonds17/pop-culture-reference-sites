import { handler } from "./get-stats"
import { apiEvent, parseBody, seedDirector, seedFilm } from "./integration/fixtures"

describe("get-stats", () => {
  it("should count all films and take the ratings and genres from watched rated films", async () => {
    await seedDirector()
    await seedDirector()
    await seedFilm({ watched: true, rating: 9, genres: ["Drama"] })
    await seedFilm({ watched: true, rating: 6, genres: ["Drama", "Comedy"] })
    await seedFilm({ watched: true, genres: ["Horror"] })
    await seedFilm({ watched: false, rating: 10, genres: ["Horror"] })

    const response = await handler(apiEvent())

    expect(response.statusCode).toBe(200)
    const stats = parseBody(response).data
    expect(stats).toMatchObject({
      totalFilms: 4,
      watchedFilms: 3,
      unwatchedFilms: 1,
      totalDirectors: 2,
      averageRating: 7.5,
      totalScore: 15,
      topGenres: [
        { genre: "Drama", count: 2 },
        { genre: "Comedy", count: 1 },
      ],
    })
    expect(stats.ratingDistribution).toMatchObject({ rating6: 1, rating9: 1, rating10: 0 })
  })
})
