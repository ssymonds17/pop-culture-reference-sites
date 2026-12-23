"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import axios from "axios"
import { useAuth } from "@clerk/nextjs"
import Skeleton from "react-loading-skeleton"
import "react-loading-skeleton/dist/skeleton.css"
import { API_ENDPOINTS } from "@/lib/api"
import { createAuthenticatedClient } from "@/lib/auth-api"
import { groupIntoTiers, moveFilm, RankedFilm } from "@/lib/topFilms"
import ProtectedRoute from "@/components/Auth/ProtectedRoute"
import MoveBar from "@/components/TopFilms/MoveBar"
import { PlacedFilm } from "@/components/TopFilms/FilmRow"
import TierSection from "@/components/TopFilms/TierSection"

const SkeletonList = () => (
  <div className="space-y-2">
    {[...Array(10)].map((_, i) => (
      <Skeleton
        key={i}
        height={300}
        baseColor="#1f2937"
        highlightColor="#374151"
      />
    ))}
  </div>
)

const PLACED_HIGHLIGHT_MS = 1500
const BADGE_GAP_BELOW_BAR = 8

const firstRowInView = (
  rows: Map<string, HTMLLIElement>,
  isInView: (row: HTMLElement) => boolean
) =>
  Array.from(rows)
    .filter(([, row]) => isInView(row))
    .sort(
      ([, a], [, b]) => a.getBoundingClientRect().top - b.getBoundingClientRect().top
    )[0]

const barBottomEdge = (bar: HTMLElement | null) =>
  bar?.getBoundingClientRect().bottom ?? 0

const register =
  <T extends HTMLElement>(elements: Map<string, T>, filmId: string) =>
  (element: T | null) => {
    if (element) elements.set(filmId, element)
    else elements.delete(filmId)
  }

const EmptyState = () => (
  <div className="text-center py-12 text-gray-400">
    No films rated 8, 9, or 10 yet.
  </div>
)

export default function TopFilmsPage() {
  const { getToken } = useAuth()
  const [films, setFilms] = useState<RankedFilm[]>([])
  const [initialOrder, setInitialOrder] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [collapsedRatings, setCollapsedRatings] = useState<Set<number>>(
    () => new Set()
  )
  const [movingId, setMovingId] = useState<string | null>(null)
  const [placed, setPlaced] = useState<PlacedFilm | null>(null)
  const rows = useRef(new Map<string, HTMLLIElement>())
  const badges = useRef(new Map<string, HTMLButtonElement>())
  const pendingFocusId = useRef<string | null>(null)
  const actionBar = useRef<HTMLDivElement>(null)
  const scrollAnchor = useRef<{
    filmId: string
    top: number
    isBadgeBelowBar: boolean
  } | null>(null)
  const placedTimer = useRef<ReturnType<typeof setTimeout>>()

  const anchorFilm = useCallback((filmId: string, target?: HTMLElement) => {
    scrollAnchor.current = null
    const barBottom = barBottomEdge(actionBar.current)
    const isInView = (element: HTMLElement) => {
      const { top, bottom } = element.getBoundingClientRect()
      return bottom > barBottom && top < window.innerHeight
    }
    const row = rows.current.get(filmId)
    // Use a row on the screen, because the user can scroll the film's row off the screen
    if (!target && row && !isInView(row)) {
      const fallback = firstRowInView(rows.current, isInView)
      if (fallback) {
        const [fallbackId, fallbackRow] = fallback
        scrollAnchor.current = {
          filmId: fallbackId,
          top: fallbackRow.getBoundingClientRect().top,
          isBadgeBelowBar: false,
        }
      }
      return
    }
    const anchor = target ?? row
    if (!anchor) return
    // For a drop, use the target in place of the placed film's badge
    const badge = target ?? badges.current.get(filmId)
    scrollAnchor.current = {
      filmId,
      top: anchor.getBoundingClientRect().top,
      isBadgeBelowBar: (badge?.getBoundingClientRect().bottom ?? 0) > barBottom,
    }
  }, [])

  // Measure after the commit, so browser scroll anchoring is already in the offset
  useLayoutEffect(() => {
    const anchor = scrollAnchor.current
    if (!anchor) return
    scrollAnchor.current = null
    const row = rows.current.get(anchor.filmId)
    if (!row) return
    const rowTop = row.getBoundingClientRect().top
    let top = anchor.top
    if (anchor.isBadgeBelowBar) {
      // A taller bar must not cover a badge that was in view, because the badge ends the move
      const badge = badges.current.get(anchor.filmId)
      const badgeOffset = badge ? badge.getBoundingClientRect().top - rowTop : 0
      const minTop =
        barBottomEdge(actionBar.current) + BADGE_GAP_BELOW_BAR - badgeOffset
      top = Math.max(anchor.top, minTop)
    }
    const offset = rowTop - top
    if (offset !== 0) window.scrollBy(0, offset)
  })

  useEffect(() => () => clearTimeout(placedTimer.current), [])

  useEffect(() => {
    const filmId = pendingFocusId.current
    if (!filmId) return
    pendingFocusId.current = null
    badges.current.get(filmId)?.focus({ preventScroll: true })
  })

  useEffect(() => {
    if (!movingId) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      anchorFilm(movingId)
      pendingFocusId.current = movingId
      setMovingId(null)
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [movingId, anchorFilm])

  useEffect(() => {
    const fetchTopFilms = async () => {
      try {
        setIsLoading(true)
        const response = await axios.get(API_ENDPOINTS.topFilms)
        const fetched: RankedFilm[] = response.data.films ?? []
        setFilms(fetched)
        setInitialOrder(fetched.map((f) => f._id))
      } catch (err) {
        console.error("Error fetching top films:", err)
        setError("Failed to load top films")
      } finally {
        setIsLoading(false)
      }
    }
    fetchTopFilms()
  }, [])

  const isDirty =
    films.length === initialOrder.length &&
    films.some((film, index) => film._id !== initialOrder[index])

  const rowRef = (filmId: string) => register(rows.current, filmId)
  const badgeRef = (filmId: string) => register(badges.current, filmId)

  const endMove = () => {
    if (movingId) anchorFilm(movingId)
    setMovingId(null)
  }

  const cancelMove = () => {
    pendingFocusId.current = movingId
    endMove()
  }

  const clearPlaced = () => {
    clearTimeout(placedTimer.current)
    setPlaced(null)
  }

  const handleBadgeClick = (filmId: string) => {
    if (filmId === movingId) {
      cancelMove()
      return
    }
    clearPlaced()
    anchorFilm(filmId)
    setMovingId(filmId)
  }

  const handleDrop = (rank: number, target: HTMLElement) => {
    if (!movingId) return
    anchorFilm(movingId, target)
    clearTimeout(placedTimer.current)
    setPlaced({ filmId: movingId, highlight: "on" })
    placedTimer.current = setTimeout(
      () => setPlaced((prev) => prev && { ...prev, highlight: "fading" }),
      PLACED_HIGHLIGHT_MS
    )
    setSuccessMessage(null)
    setError(null)
    setFilms((prev) =>
      moveFilm(prev, prev.findIndex((film) => film._id === movingId), rank)
    )
    pendingFocusId.current = movingId
    setMovingId(null)
  }

  const handleSave = async () => {
    if (!isDirty) return
    endMove()
    try {
      setIsSaving(true)
      setError(null)
      setSuccessMessage(null)
      const client = await createAuthenticatedClient(getToken)
      const filmIds = films.map((f) => f._id)
      await client.put(API_ENDPOINTS.topFilms, { filmIds })
      setInitialOrder(filmIds)
      setSuccessMessage("Top films order saved")
    } catch (err) {
      const message =
        axios.isAxiosError(err) && err.response?.data?.message
          ? err.response.data.message
          : "Failed to save top films order"
      setError(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleReset = () => {
    endMove()
    setFilms((prev) => {
      const byId = new Map(prev.map((f) => [f._id, f]))
      return initialOrder
        .map((id) => byId.get(id))
        .filter((f): f is RankedFilm => Boolean(f))
        .map((film, i) => ({ ...film, rank: i + 1 }))
    })
    setError(null)
    setSuccessMessage(null)
  }

  const handleToggleTier = (rating: number) => {
    setCollapsedRatings((prev) => {
      const next = new Set(prev)
      if (next.has(rating)) next.delete(rating)
      else next.add(rating)
      return next
    })
  }

  const movingFilm = films.find((film) => film._id === movingId)

  const renderBody = () => {
    if (isLoading) return <SkeletonList />
    if (films.length === 0) return <EmptyState />
    return (
      <div className="w-full max-w-2xl mx-auto">
        {groupIntoTiers(films).map((tier) => (
          <TierSection
            key={tier.rating}
            tier={tier}
            isCollapsed={collapsedRatings.has(tier.rating)}
            onToggle={handleToggleTier}
            movingId={movingId}
            onBadgeClick={handleBadgeClick}
            placed={placed}
            onDrop={handleDrop}
            rowRef={rowRef}
            badgeRef={badgeRef}
          />
        ))}
      </div>
    )
  }

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div>
          <h1 className="text-4xl font-bold mb-2">Top Films</h1>
          <p className="text-gray-400">
            Tap a film&apos;s rank to move it, then choose a slot in its tier.
            Tap a tier&apos;s rating to collapse it.
          </p>
        </div>

        {/* Action bar - pins to the top of the viewport while scrolling the list */}
        <div
          ref={actionBar}
          className="sticky top-0 z-30 -mx-4 px-4 py-3 flex flex-wrap items-center justify-end gap-3 bg-gray-950/95 backdrop-blur border-b border-gray-800"
        >
          {movingFilm && <MoveBar film={movingFilm} onCancel={cancelMove} />}
          {isDirty && !isSaving && (
            <button
              onClick={handleReset}
              className="px-4 py-2 text-sm text-gray-300 hover:text-white transition-colors"
            >
              Reset
            </button>
          )}
          <button
            onClick={handleSave}
            disabled={!isDirty || isSaving || isLoading}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:bg-gray-700 disabled:cursor-not-allowed"
          >
            {isSaving ? "Saving..." : "Save order"}
          </button>
        </div>

        {error && (
          <div className="bg-red-900/20 border border-red-900 text-red-400 px-4 py-3 rounded">
            {error}
          </div>
        )}
        {successMessage && (
          <div className="bg-green-900/20 border border-green-900 text-green-400 px-4 py-3 rounded">
            {successMessage}
          </div>
        )}

        {renderBody()}
      </div>
    </ProtectedRoute>
  )
}
