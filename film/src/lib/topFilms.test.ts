import { groupIntoTiers, RankedFilm } from './topFilms'

const film = (id: string, rating: number, rank: number): RankedFilm => ({
  _id: id,
  title: `Film ${id}`,
  year: 2000,
  directors: [],
  watched: true,
  genres: [],
  tmdbId: id,
  rating,
  rank,
})

describe('groupIntoTiers', () => {
  it('gives one group for each rating, in list order', () => {
    const films = [film('a', 10, 1), film('b', 10, 2), film('c', 9, 3), film('d', 8, 4), film('e', 8, 5)]

    expect(groupIntoTiers(films)).toEqual([
      { rating: 10, films: [films[0], films[1]] },
      { rating: 9, films: [films[2]] },
      { rating: 8, films: [films[3], films[4]] },
    ])
  })

  it('gives no groups for an empty list', () => {
    expect(groupIntoTiers([])).toEqual([])
  })
})
