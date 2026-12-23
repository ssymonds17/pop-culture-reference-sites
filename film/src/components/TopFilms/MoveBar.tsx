import { RankedFilm } from "@/lib/topFilms"
import { getTmdbPosterUrl } from "@/lib/utils"

interface MoveBarProps {
  film: RankedFilm
  onCancel: () => void
}

export default function MoveBar({ film, onCancel }: MoveBarProps) {
  return (
    <div
      role="group"
      aria-label="Moving film"
      className="order-last w-full flex items-center gap-3 min-w-0 sm:order-first sm:w-auto sm:flex-1"
    >
      {film.posterPath ? (
        <img
          src={getTmdbPosterUrl(film.posterPath, "w92")}
          alt=""
          className="w-8 h-12 shrink-0 rounded object-cover"
        />
      ) : (
        <div className="w-8 h-12 shrink-0 rounded bg-gray-800" />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-semibold truncate">{film.title}</p>
        <p className="text-sm text-gray-400">
          {film.year} · rank {film.rank}
        </p>
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="shrink-0 px-3 py-2 text-sm text-gray-300 rounded border border-gray-700 hover:text-white hover:border-gray-500 transition-colors"
      >
        Cancel
      </button>
    </div>
  )
}
