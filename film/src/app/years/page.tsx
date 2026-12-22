"use client"

import { RefObject, useEffect, useRef, useState } from "react"
import axios from "axios"
import { API_ENDPOINTS } from "@/lib/api"
import { YearStats } from "@/types"
import Skeleton from "react-loading-skeleton"
import "react-loading-skeleton/dist/skeleton.css"
import YearDetails from "@/components/Years/YearDetails"
import ProtectedRoute from "@/components/Auth/ProtectedRoute"

type MetricKey =
  | "yearScore"
  | "totalFilms"
  | "watchedFilms"
  | "averageRating"
  | "percentRated6Plus"

interface Metric {
  key: MetricKey
  label: string
  color: string
  format: (value: number) => string
}

const METRICS: Metric[] = [
  { key: "yearScore", label: "Year Score", color: "#0ea5e9", format: (v) => v.toFixed(1) },
  { key: "totalFilms", label: "Total Films", color: "#22c55e", format: (v) => String(v) },
  { key: "watchedFilms", label: "Watched Films", color: "#a855f7", format: (v) => String(v) },
  { key: "averageRating", label: "Avg Rating", color: "#f59e0b", format: (v) => v.toFixed(2) },
  { key: "percentRated6Plus", label: "% Above 6", color: "#ec4899", format: (v) => `${v.toFixed(1)}%` },
]

type SortOrder = "year" | "desc" | "asc"

const SORT_OPTIONS: { key: SortOrder; label: string }[] = [
  { key: "year", label: "Year" },
  { key: "desc", label: "High to low" },
  { key: "asc", label: "Low to high" },
]

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
}

function sortYears(years: YearStats[], metricKey: MetricKey, sort: SortOrder): YearStats[] {
  return [...years].sort((a, b) => {
    if (sort === "year") return b.year - a.year
    const aValue = a[metricKey]
    const bValue = b[metricKey]
    if (aValue == null || bValue == null) {
      if (aValue != null) return -1
      if (bValue != null) return 1
    } else if (aValue !== bValue) {
      return sort === "asc" ? aValue - bValue : bValue - aValue
    }
    return a.year - b.year
  })
}

interface YearTableProps {
  years: YearStats[]
  metric: Metric
  selectedYear: number | undefined
  onSelect: (year: YearStats) => void
}

function YearTable({ years, metric, selectedYear, onSelect }: YearTableProps) {
  const max = Math.max(0, ...years.map((y) => y[metric.key] ?? 0))
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{metric.label} by year</caption>
      <thead>
        <tr className="bg-gray-800 border-b border-gray-700">
          <th scope="col" className="w-24 px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">
            Year
          </th>
          <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">
            {metric.label}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-800">
        {years.map((yearStats) => {
          const value = yearStats[metric.key]
          const isSelected = yearStats.year === selectedYear
          return (
            <tr
              key={yearStats.year}
              onClick={() => onSelect(yearStats)}
              aria-current={isSelected ? "true" : undefined}
              className={`cursor-pointer ${isSelected ? "bg-film-900/50" : "hover:bg-gray-800/50"}`}
            >
              <td className="px-4 py-3">
                {/* No handler: the click, Enter or Space bubbles to the row's onClick */}
                <button type="button" className="font-medium">
                  {yearStats.year}
                </button>
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0" aria-hidden="true">
                    {value != null && max > 0 && (
                      <div
                        className="h-2.5 rounded-r"
                        style={{ width: `${(value / max) * 100}%`, backgroundColor: metric.color }}
                      />
                    )}
                  </div>
                  <span className="w-16 shrink-0 text-right tabular-nums">
                    {value == null ? "-" : metric.format(value)}
                  </span>
                </div>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function BackToTopButton({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const heading = headingRef.current
    if (!heading) return
    const observer = new IntersectionObserver((entries) => setVisible(!entries[entries.length - 1].isIntersecting))
    observer.observe(heading)
    return () => observer.disconnect()
  }, [headingRef])

  if (!visible) return null

  const handleClick = () => {
    window.scrollTo({ top: 0, behavior: scrollBehavior() })
    // A focus that scrolls would stop the smooth scroll
    headingRef.current?.focus({ preventScroll: true })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Back to top"
      className="fixed bottom-4 right-4 z-40 flex h-11 w-11 items-center justify-center rounded-full bg-film-700 text-white shadow-lg transition-colors hover:bg-film-600"
    >
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 19V5m-7 7l7-7 7 7" />
      </svg>
    </button>
  )
}

export default function YearsPage() {
  return (
    <ProtectedRoute>
      <Years />
    </ProtectedRoute>
  )
}

function Years() {
  const [years, setYears] = useState<YearStats[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedYear, setSelectedYear] = useState<YearStats | null>(null)
  const [selectedMetric, setSelectedMetric] = useState<MetricKey>("yearScore")
  const [sortOrder, setSortOrder] = useState<SortOrder>("year")
  const detailsRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Only the latest refresh may update the stats, so an earlier one landing late cannot undo an edit
  const latestRefreshRef = useRef(0)

  const activeMetric =
    METRICS.find((m) => m.key === selectedMetric) ?? METRICS[0]

  useEffect(() => {
    const fetchYears = async () => {
      try {
        setLoading(true)
        const response = await axios.get(API_ENDPOINTS.years)
        setYears(response.data.data)
        setError(null)
      } catch (err) {
        console.error("Error fetching years:", err)
        setError("Failed to load year statistics")
      } finally {
        setLoading(false)
      }
    }

    fetchYears()
  }, [])

  // Quiet, so the open year stays on screen; its stats are swapped for the recalculated ones
  const handleYearFilmUpdated = async () => {
    const refreshId = ++latestRefreshRef.current
    try {
      const response = await axios.get<{ data: YearStats[] }>(API_ENDPOINTS.years)
      if (refreshId !== latestRefreshRef.current) return
      const refreshedYears = response.data.data
      setYears(refreshedYears)
      setSelectedYear((current) =>
        current ? (refreshedYears.find((y) => y.year === current.year) ?? current) : current
      )
    } catch (err) {
      console.error("Error refreshing year statistics:", err)
    }
  }

  const sortedYears = sortYears(years, selectedMetric, sortOrder)

  // Bring the panel into view when a different year is picked, not when its stats refresh
  const selectedYearNumber = selectedYear?.year
  useEffect(() => {
    if (selectedYearNumber !== undefined) {
      detailsRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" })
    }
  }, [selectedYearNumber])

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-500">{error}</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-16">
      <div>
        <h1 ref={headingRef} tabIndex={-1} className="text-4xl font-bold mb-2 focus:outline-none">
          Year Analysis
        </h1>
        <p className="text-gray-400">
          {activeMetric.label} by year. Select a year to see its stats and films.
        </p>
      </div>

      {loading ? (
        <Skeleton height={420} baseColor="#1f2937" highlightColor="#374151" />
      ) : years.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          No year data available.
        </div>
      ) : (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
          <div className="mb-4 flex flex-wrap gap-x-6 gap-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Metric:
              </label>
              <div className="flex flex-wrap gap-2">
                {METRICS.map((metric) => (
                  <button
                    key={metric.key}
                    onClick={() => setSelectedMetric(metric.key)}
                    aria-pressed={selectedMetric === metric.key}
                    className={`px-4 py-2 rounded text-sm font-medium transition-colors ${
                      selectedMetric === metric.key
                        ? "bg-film-700 text-white"
                        : "bg-gray-800 text-gray-300 hover:bg-gray-700"
                    }`}
                  >
                    {metric.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Sort:
              </label>
              <div className="flex flex-wrap gap-2">
                {SORT_OPTIONS.map((option) => (
                  <button
                    key={option.key}
                    onClick={() => setSortOrder(option.key)}
                    aria-pressed={sortOrder === option.key}
                    className={`px-4 py-2 rounded text-sm font-medium transition-colors ${
                      sortOrder === option.key
                        ? "bg-film-700 text-white"
                        : "bg-gray-800 text-gray-300 hover:bg-gray-700"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <YearTable
            years={sortedYears}
            metric={activeMetric}
            selectedYear={selectedYearNumber}
            onSelect={setSelectedYear}
          />
        </div>
      )}

      <div ref={detailsRef}>
        {selectedYear && (
          <YearDetails
            key={selectedYear.year}
            yearStats={selectedYear}
            onClose={() => setSelectedYear(null)}
            onFilmUpdated={handleYearFilmUpdated}
          />
        )}
      </div>

      <BackToTopButton headingRef={headingRef} />
    </div>
  )
}
