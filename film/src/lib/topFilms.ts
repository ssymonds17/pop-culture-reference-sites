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
