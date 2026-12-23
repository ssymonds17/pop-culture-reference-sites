"use client"

import { useEffect, useRef, useState } from "react"
import axios from "axios"
import { useAuth } from "@clerk/nextjs"
import Skeleton from "react-loading-skeleton"
import "react-loading-skeleton/dist/skeleton.css"
import { API_ENDPOINTS } from "@/lib/api"
import { createAuthenticatedClient } from "@/lib/auth-api"
import { groupIntoTiers, moveFilm, RankedFilm } from "@/lib/topFilms"
import ProtectedRoute from "@/components/Auth/ProtectedRoute"
import MoveBar from "@/components/TopFilms/MoveBar"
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
  const badges = useRef(new Map<string, HTMLButtonElement>())
  const pendingFocusId = useRef<string | null>(null)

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
      pendingFocusId.current = movingId
      setMovingId(null)
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [movingId])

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

  const badgeRef = (filmId: string) => (element: HTMLButtonElement | null) => {
    if (element) badges.current.set(filmId, element)
    else badges.current.delete(filmId)
  }

  const cancelMove = () => {
    pendingFocusId.current = movingId
    setMovingId(null)
  }

  const handleBadgeClick = (filmId: string) => {
    if (filmId === movingId) cancelMove()
    else setMovingId(filmId)
  }

  const handleDrop = (rank: number) => {
    if (!movingId) return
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
    setMovingId(null)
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
    setMovingId(null)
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
            onDrop={handleDrop}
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
        <div className="sticky top-0 z-30 -mx-4 px-4 py-3 flex flex-wrap items-center justify-end gap-3 bg-gray-950/95 backdrop-blur border-b border-gray-800">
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
