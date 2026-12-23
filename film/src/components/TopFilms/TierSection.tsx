"use client"

import RatingBadge from "@/components/Rating/RatingBadge"
import { Tier } from "@/lib/topFilms"
import FilmRow from "./FilmRow"

interface TierSectionProps {
  tier: Tier
  isCollapsed: boolean
  onToggle: (rating: number) => void
  onPlace: (index: number, newRank: number) => void
}

const filmCount = (count: number) => `${count} ${count === 1 ? "film" : "films"}`

export default function TierSection({
  tier,
  isCollapsed,
  onToggle,
  onPlace,
}: TierSectionProps) {
  const listId = `tier-${tier.rating}-films`
  const tierRanks = tier.films.map((film) => film.rank)

  return (
    <section className="pt-12 first:pt-4">
      <h2>
        <button
          type="button"
          onClick={() => onToggle(tier.rating)}
          aria-expanded={!isCollapsed}
          aria-controls={listId}
          aria-label={`Rating ${tier.rating} tier, ${filmCount(tier.films.length)}`}
          className="group w-full pb-8 flex items-center gap-4 text-gray-400 enabled:hover:text-gray-200"
        >
          <span className="flex-1 border-t-2 border-gray-600 group-enabled:group-hover:border-gray-400" />
          <RatingBadge rating={tier.rating} size="lg" />
          <svg
            className={`h-5 w-5 ${isCollapsed ? "-rotate-90" : ""}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
          </svg>
          {isCollapsed && (
            <span className="text-sm">· {filmCount(tier.films.length)}</span>
          )}
          <span className="flex-1 border-t-2 border-gray-600 group-enabled:group-hover:border-gray-400" />
        </button>
      </h2>
      {!isCollapsed && (
        <ol
          id={listId}
          start={tierRanks[0]}
          className="list-none space-y-2 pl-0"
        >
          {tier.films.map((film) => (
            <FilmRow
              key={film._id}
              film={film}
              index={film.rank - 1}
              tierRanks={tierRanks}
              onPlace={onPlace}
            />
          ))}
        </ol>
      )}
    </section>
  )
}
