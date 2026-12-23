"use client"

import RatingBadge from "@/components/Rating/RatingBadge"
import { getMoveTargets, Tier } from "@/lib/topFilms"
import FilmRow, { PlacedHighlight } from "./FilmRow"
import MoveTargetRow from "./MoveTargetRow"

interface TierSectionProps {
  tier: Tier
  isCollapsed: boolean
  onToggle: (rating: number) => void
  movingId: string | null
  onBadgeClick: (filmId: string) => void
  placed: { filmId: string; highlight: PlacedHighlight } | null
  onDrop: (rank: number, target: HTMLElement) => void
  rowRef: (filmId: string) => (element: HTMLLIElement | null) => void
  badgeRef: (filmId: string) => (element: HTMLButtonElement | null) => void
}

const filmCount = (count: number) => `${count} ${count === 1 ? "film" : "films"}`

export default function TierSection({
  tier,
  isCollapsed,
  onToggle,
  movingId,
  onBadgeClick,
  placed,
  onDrop,
  rowRef,
  badgeRef,
}: TierSectionProps) {
  const listId = `tier-${tier.rating}-films`
  const movingFilm = tier.films.find((film) => film._id === movingId)
  const targets = new Map(
    movingFilm
      ? getMoveTargets(tier.films, movingFilm._id).map((target) => [target.before, target.rank])
      : []
  )
  const renderTarget = (before: number) => {
    const rank = targets.get(before)
    if (!movingFilm || rank === undefined) return null
    return (
      <MoveTargetRow
        key={`target-${before}`}
        title={movingFilm.title}
        rank={rank}
        onSelect={onDrop}
      />
    )
  }

  return (
    <section className="pt-12 first:pt-4">
      <h2>
        <button
          type="button"
          onClick={() => onToggle(tier.rating)}
          disabled={Boolean(movingFilm)}
          aria-expanded={!isCollapsed}
          aria-controls={listId}
          aria-label={`Rating ${tier.rating} tier, ${filmCount(tier.films.length)}`}
          className="group w-full pb-8 grid grid-cols-[1fr_auto_1fr] items-center gap-4 text-gray-400 enabled:hover:text-gray-200"
        >
          <span className="border-t-2 border-gray-600 group-enabled:group-hover:border-gray-400" />
          <RatingBadge rating={tier.rating} size="lg" />
          <span className="flex items-center gap-4">
            <span className="flex-1 border-t-2 border-gray-600 group-enabled:group-hover:border-gray-400" />
            <svg
              className={`h-5 w-5 shrink-0 ${isCollapsed ? "-rotate-90" : ""}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
            </svg>
          </span>
        </button>
      </h2>
      {isCollapsed && (
        <p className="-mt-4 flex justify-center">
          <span className="px-3 py-1 rounded-full bg-gray-800 text-sm text-gray-400">
            {filmCount(tier.films.length)}
          </span>
        </p>
      )}
      {!isCollapsed && (
        <ol
          id={listId}
          className="list-none space-y-2 pl-0"
        >
          {tier.films.flatMap((film, index) => [
            renderTarget(index),
            <FilmRow
              key={film._id}
              film={film}
              canMove={tier.films.length > 1}
              isMoving={film._id === movingId}
              placedHighlight={
                film._id === placed?.filmId ? placed.highlight : null
              }
              onBadgeClick={onBadgeClick}
              rowRef={rowRef(film._id)}
              badgeRef={badgeRef(film._id)}
            />,
          ])}
          {renderTarget(tier.films.length)}
        </ol>
      )}
    </section>
  )
}
