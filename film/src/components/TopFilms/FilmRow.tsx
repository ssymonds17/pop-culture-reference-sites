"use client"

import { useState } from "react"
import { RankedFilm } from "@/lib/topFilms"
import {
  formatDirectorNames,
  formatDuration,
  getTmdbPosterUrl,
} from "@/lib/utils"

interface FilmRowProps {
  film: RankedFilm
  index: number
  tierRanks: number[]
  onPlace: (index: number, newRank: number) => void
}

export default function FilmRow({ film, index, tierRanks, onPlace }: FilmRowProps) {
  const [isRankModalOpen, setIsRankModalOpen] = useState(false)
  const canReorder = tierRanks.length > 1

  return (
    <li>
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
              onClick={() => canReorder && setIsRankModalOpen(true)}
              disabled={!canReorder}
              aria-label={`Change rank for ${film.title}, currently rank ${film.rank}`}
              className="absolute top-2 right-2 inline-flex items-center justify-center min-w-10 h-10 px-2 rounded-full bg-gray-900/90 text-film-400 font-bold text-lg ring-2 ring-black/40 shadow-md transition-colors enabled:hover:bg-gray-800 enabled:hover:text-film-300 disabled:cursor-default"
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

      {isRankModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setIsRankModalOpen(false)}
        >
          <div
            className="bg-gray-900 border border-gray-800 rounded-lg p-6 max-w-sm w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold mb-1">Move to rank</h2>
            <p className="text-gray-400 text-sm mb-4 truncate">{film.title}</p>
            <div className="grid grid-cols-5 gap-2">
              {tierRanks.map((rank) => (
                <button
                  key={rank}
                  onClick={() => {
                    onPlace(index, rank)
                    setIsRankModalOpen(false)
                  }}
                  className={`py-2 rounded font-medium transition-colors ${
                    rank === film.rank
                      ? "bg-blue-600 text-white"
                      : "bg-gray-800 text-gray-300 hover:bg-gray-700"
                  }`}
                >
                  {rank}
                </button>
              ))}
            </div>
            <div className="flex justify-end mt-6">
              <button
                onClick={() => setIsRankModalOpen(false)}
                className="px-4 py-2 bg-gray-800 text-gray-300 rounded hover:bg-gray-700 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </li>
  )
}
