import { Film } from '@/types'

export type RankedFilm = Film & { rank: number; rating: number }

export interface Tier {
  rating: number
  films: RankedFilm[]
}

export const groupIntoTiers = (films: RankedFilm[]): Tier[] =>
  films.reduce<Tier[]>((tiers, film) => {
    const last = tiers[tiers.length - 1]
    if (last?.rating === film.rating) last.films.push(film)
    else tiers.push({ rating: film.rating, films: [film] })
    return tiers
  }, [])

export interface MoveTarget {
  // Index in the tier of the film the target sits before; the tier length means after the last film
  before: number
  rank: number
}

export const moveFilm = (
  films: RankedFilm[],
  fromIndex: number,
  newRank: number
): RankedFilm[] => {
  const toIndex = newRank - 1
  if (
    fromIndex < 0 ||
    fromIndex >= films.length ||
    toIndex < 0 ||
    toIndex >= films.length ||
    toIndex === fromIndex
  ) {
    return films
  }
  const next = [...films]
  const [moved] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, moved)
  return next.map((film, i) => ({ ...film, rank: i + 1 }))
}

export const getMoveTargets = (
  tierFilms: RankedFilm[],
  movingId: string
): MoveTarget[] => {
  const moving = tierFilms.findIndex((film) => film._id === movingId)
  if (moving === -1) return []
  const targets: MoveTarget[] = []
  for (let before = 0; before <= tierFilms.length; before++) {
    if (before < moving) targets.push({ before, rank: tierFilms[before].rank })
    else if (before > moving + 1) targets.push({ before, rank: tierFilms[before - 1].rank })
  }
  return targets
}
