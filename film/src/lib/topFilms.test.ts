import { getMoveTargets, groupIntoTiers, moveFilm, RankedFilm } from './topFilms'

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

describe('moveFilm', () => {
  const films = [film('a', 10, 1), film('b', 10, 2), film('c', 10, 3), film('d', 9, 4)]
  const order = (list: RankedFilm[]) => list.map((f) => [f._id, f.rank])

  it('moves a film up and gives every film its new rank', () => {
    expect(order(moveFilm(films, 2, 1))).toEqual([['c', 1], ['a', 2], ['b', 3], ['d', 4]])
  })

  it('moves a film down and gives every film its new rank', () => {
    expect(order(moveFilm(films, 0, 3))).toEqual([['b', 1], ['c', 2], ['a', 3], ['d', 4]])
  })

  it('does not change the list for a rank outside it', () => {
    expect(moveFilm(films, 0, 5)).toBe(films)
  })

  it('does not change the list for rank 0', () => {
    expect(moveFilm(films, 0, 0)).toBe(films)
  })

  it('does not change the list for a film that is not in it', () => {
    expect(moveFilm(films, -1, 2)).toBe(films)
  })

  it("does not change the list for the film's own rank", () => {
    expect(moveFilm(films, 1, 2)).toBe(films)
  })
})

describe('getMoveTargets', () => {
  // The tier starts at rank 11, so tier indexes and ranks differ
  const tier = [film('a', 9, 11), film('b', 9, 12), film('c', 9, 13), film('d', 9, 14)]

  it('skips the two slots next to a film at the start of its tier', () => {
    expect(getMoveTargets(tier, 'a')).toEqual([
      { before: 2, rank: 12 },
      { before: 3, rank: 13 },
      { before: 4, rank: 14 },
    ])
  })

  it('skips the two slots next to a film in the middle of its tier', () => {
    expect(getMoveTargets(tier, 'b')).toEqual([
      { before: 0, rank: 11 },
      { before: 3, rank: 13 },
      { before: 4, rank: 14 },
    ])
  })

  it('skips the two slots next to a film at the end of its tier', () => {
    expect(getMoveTargets(tier, 'd')).toEqual([
      { before: 0, rank: 11 },
      { before: 1, rank: 12 },
      { before: 2, rank: 13 },
    ])
  })

  it('gives no targets for a film alone in its tier', () => {
    expect(getMoveTargets([film('a', 9, 11)], 'a')).toEqual([])
  })

  it('gives no targets for a film that is not in the tier', () => {
    expect(getMoveTargets(tier, 'x')).toEqual([])
  })
})
