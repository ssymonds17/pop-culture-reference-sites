"use client"

import { useEffect, useRef, useState } from "react"
import axios from "axios"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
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

  const chartData = sortYears(years, selectedMetric, sortOrder)

  // Fire on a click anywhere in a year's column (via the chart's activeLabel) so
  // years with a 0 score — which have no bar to click — can still be opened
  const handleChartClick = (state: { activeLabel?: string | number }) => {
    const year = state?.activeLabel
    if (year == null) return
    const stats = years.find((y) => String(y.year) === String(year))
    if (stats) setSelectedYear(stats)
  }

  // Bring the panel into view when a different year is picked, not when its stats refresh
  const selectedYearNumber = selectedYear?.year
  useEffect(() => {
    if (selectedYearNumber !== undefined) {
      detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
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
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl font-bold mb-2">Year Analysis</h1>
        <p className="text-gray-400">
          {activeMetric.label} by year. Click a year to see its stats and films
          below the chart.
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
          <ResponsiveContainer width="100%" height={420}>
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 10, left: 0, bottom: 10 }}
              onClick={handleChartClick}
              className="cursor-pointer"
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#374151"
                vertical={false}
              />
              <XAxis dataKey="year" stroke="#9ca3af" tick={{ fontSize: 12 }} />
              <YAxis stroke="#9ca3af" tick={{ fontSize: 12 }} />
              <Tooltip
                cursor={{ fill: "rgba(255,255,255,0.05)" }}
                contentStyle={{
                  backgroundColor: "#111827",
                  border: "1px solid #1f2937",
                  borderRadius: "0.5rem",
                }}
                labelStyle={{ color: "#e5e7eb" }}
                formatter={(value) => [
                  value == null ? "-" : activeMetric.format(Number(value)),
                  activeMetric.label,
                ]}
              />
              <Bar
                dataKey={activeMetric.key}
                fill={activeMetric.color}
                radius={[4, 4, 0, 0]}
                minPointSize={2}
                cursor="pointer"
              >
                {chartData.map((entry) => (
                  <Cell
                    key={entry.year}
                    fill={activeMetric.color}
                    fillOpacity={
                      selectedYear && selectedYear.year !== entry.year ? 0.35 : 1
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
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
    </div>
  )
}
