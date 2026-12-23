"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { useAuth } from "@clerk/nextjs"
import Skeleton from "react-loading-skeleton"
import "react-loading-skeleton/dist/skeleton.css"
import { API_ENDPOINTS } from "@/lib/api"
import { createAuthenticatedClient } from "@/lib/auth-api"
import { groupIntoTiers, RankedFilm } from "@/lib/topFilms"
import ProtectedRoute from "@/components/Auth/ProtectedRoute"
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

  const handlePlace = (index: number, newRank: number) => {
    setSuccessMessage(null)
    setError(null)
    setFilms((prev) => {
      const targetIndex = newRank - 1
      if (
        index < 0 ||
        index >= prev.length ||
        targetIndex < 0 ||
        targetIndex >= prev.length ||
        targetIndex === index
      ) {
        return prev
      }
      // The dropdown only offers ranks within the film's own tier, so a move
      // always stays inside that tier and preserves the tier grouping.
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(targetIndex, 0, moved)
      return next.map((film, i) => ({ ...film, rank: i + 1 }))
    })
  }

  const handleSave = async () => {
    if (!isDirty) return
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
            onPlace={handlePlace}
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
            Rank your 8, 9, and 10-rated films by choosing a position within
            each tier. Films can only be moved within their own tier.
          </p>
        </div>

        {/* Action bar - pins to the top of the viewport while scrolling the list */}
        <div className="sticky top-0 z-30 -mx-4 px-4 py-3 flex items-center justify-end gap-3 bg-gray-950/95 backdrop-blur border-b border-gray-800">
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
