'use client'

import { useState } from 'react'
import { AnalyticsEvents, trackEvent } from '@/lib/analytics'
import type { SavedItem } from '@/types/database'

type PlaceInput = Pick<
  SavedItem,
  | 'id'
  | 'url'
  | 'platform'
  | 'title'
  | 'location_country'
  | 'location_city'
  | 'place_name'
  | 'latitude'
  | 'longitude'
  | 'category'
  | 'planned_date'
  | 'experience_kind'
  | 'experience_id'
>

interface CalculateTripForMeProps {
  places: PlaceInput[]
  source: 'share' | 'public_board'
}

export default function CalculateTripForMe({ places, source }: CalculateTripForMeProps) {
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState('')
  const [adults, setAdults] = useState(2)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{
    label: string
    note: string | null
    assumptions: string[]
    originLabel?: string
  } | null>(null)

  const run = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/trips/personalise-cost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          adults,
          childAges: [],
          places: places.map((p) => ({
            id: p.id,
            url: p.url,
            platform: p.platform,
            title: p.title,
            location_country: p.location_country,
            location_city: p.location_city,
            place_name: p.place_name,
            latitude: p.latitude,
            longitude: p.longitude,
            category: p.category,
            planned_date: p.planned_date,
            experience_kind: p.experience_kind,
            experience_id: p.experience_id,
          })),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "That didn't work. Try again.")
      setResult({
        label: data.label,
        note: data.note ?? null,
        assumptions: Array.isArray(data.assumptions) ? data.assumptions : [],
        originLabel: data.originLabel,
      })
      trackEvent(AnalyticsEvents.calculateTripForMe, { source, place_count: places.length })
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
      setResult(null)
    } finally {
      setLoading(false)
    }
  }

  if (places.length === 0) return null

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-gray-900">Calculate this trip for me</h3>
          <p className="mt-1 text-sm text-gray-600">
            Use your own starting point. The original board stays as it is.
          </p>
        </div>
        {!open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex h-10 shrink-0 items-center rounded-full bg-sky-500 px-4 text-sm font-medium text-white hover:bg-sky-600"
          >
            Estimate for me
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
            <div>
              <label htmlFor="calc-from" className="mb-1 block text-xs font-medium text-gray-600">
                Starting postcode or town
              </label>
              <input
                id="calc-from"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                placeholder="SO50 5AA or Eastleigh"
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900"
              />
            </div>
            <div>
              <label htmlFor="calc-adults" className="mb-1 block text-xs font-medium text-gray-600">
                Adults
              </label>
              <input
                id="calc-adults"
                type="number"
                min={1}
                max={12}
                value={adults}
                onChange={(e) => setAdults(Number(e.target.value) || 1)}
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 sm:w-24"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={run}
                disabled={loading || !from.trim()}
                className="h-10 w-full rounded-full bg-sky-500 px-4 text-sm font-medium text-white hover:bg-sky-600 disabled:opacity-60 sm:w-auto"
              >
                {loading ? 'Estimating…' : 'See estimate'}
              </button>
            </div>
          </div>
          {error ? <p className="text-sm text-amber-700">{error}</p> : null}
          {result ? (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
              <p className="text-lg font-semibold text-gray-900">{result.label}</p>
              {result.originLabel ? (
                <p className="mt-1 text-sm text-gray-600">From {result.originLabel}</p>
              ) : null}
              {result.note ? <p className="mt-1 text-sm text-gray-600">{result.note}</p> : null}
              {result.assumptions.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-gray-500">
                  {result.assumptions.slice(0, 4).map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
