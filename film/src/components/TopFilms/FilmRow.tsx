import { RankedFilm } from "@/lib/topFilms"
import {
  formatDirectorNames,
  formatDuration,
  getTmdbPosterUrl,
} from "@/lib/utils"

export type PlacedHighlight = "on" | "fading"

export interface PlacedFilm {
  filmId: string
  highlight: PlacedHighlight
}

interface FilmRowProps {
  film: RankedFilm
  canMove: boolean
  isMoving: boolean
  placedHighlight: PlacedHighlight | null
  onBadgeClick: (filmId: string) => void
  rowRef: (element: HTMLLIElement | null) => void
  badgeRef: (element: HTMLButtonElement | null) => void
}

const highlightClass = (
  isMoving: boolean,
  placedHighlight: PlacedHighlight | null
) => {
  if (isMoving) return "ring-2 ring-film-400 bg-film-400/10"
  if (placedHighlight === "on") return "ring-2 ring-film-400"
  if (placedHighlight === "fading")
    return "ring-2 ring-transparent transition-shadow duration-700 motion-reduce:transition-none"
  return ""
}

export default function FilmRow({
  film,
  canMove,
  isMoving,
  placedHighlight,
  onBadgeClick,
  rowRef,
  badgeRef,
}: FilmRowProps) {
  return (
    <li
      ref={rowRef}
      className={`rounded-lg py-2 ${highlightClass(isMoving, placedHighlight)}`}
    >
      <div className="flex items-stretch">
        {/* Left half: poster pushed to the centre line (under the tier badge) */}
        <div className="w-1/2 flex justify-end pr-4">
          <div className="relative w-40 sm:w-56 shrink-0 overflow-hidden rounded-lg border border-gray-800">
            {film.posterPath ? (
              <img
                src={getTmdbPosterUrl(film.posterPath, "w342")}
                alt={film.title}
                className="w-full h-auto object-cover aspect-[2/3]"
              />
            ) : (
              <div className="w-full aspect-[2/3] bg-gray-800 flex items-center justify-center text-gray-500 text-sm">
                No poster
              </div>
            )}
            <button
              ref={badgeRef}
              onClick={() => onBadgeClick(film._id)}
              disabled={!canMove}
              aria-pressed={isMoving}
              aria-label={`Change rank for ${film.title}, currently rank ${film.rank}`}
              className={`absolute top-2 right-2 inline-flex items-center justify-center min-w-10 h-10 px-2 rounded-full font-bold text-lg ring-2 ring-black/40 shadow-md transition-colors disabled:cursor-default ${
                isMoving
                  ? "bg-film-400 text-gray-950"
                  : "bg-gray-900/90 text-film-400 enabled:hover:bg-gray-800 enabled:hover:text-film-300"
              }`}
            >
              {film.rank}
            </button>
          </div>
        </div>

        {/* Right half: details start at the centre line */}
        <div className="w-1/2 flex flex-col justify-center pl-4 min-w-0 space-y-1">
          <h3 className="font-semibold text-xl leading-tight break-words">
            {film.title}
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-sm text-gray-400">
            <span>{film.year}</span>
            {film.duration && (
              <>
                <span className="text-gray-600">•</span>
                <span>{formatDuration(film.duration)}</span>
              </>
            )}
          </div>
          <div className="text-sm text-gray-400 break-words">
            {formatDirectorNames(film.directors)}
          </div>
        </div>
      </div>
    </li>
  )
}
