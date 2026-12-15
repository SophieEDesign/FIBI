'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import EstimateVisitModal from '@/components/EstimateVisitModal'
import { formatPriceRange } from '@/lib/costing/currency'
import type { CostEstimateInput } from '@/lib/costing/types'
import type { StoredScenarioLike } from '@/lib/costing/saved-item'
import { totalForTrip } from '@/lib/costing/trip-places'
import { tripTotalLabel, tripTotalNote } from '@/lib/costing/trip-total'
import type { TravelProfile } from '@/lib/travel-profile'
import type { SavedItem } from '@/types/database'

interface TripCostSummaryProps {
  places: SavedItem[]
  profile: TravelProfile | null
  profileChecked: boolean
  scenarios: Record<string, StoredScenarioLike>
  /** Keep the trip total in sync when an estimate is saved in the modal. */
  onScenarioSaved?: (itemId: string, input: CostEstimateInput) => void
}

function titleOf(item: SavedItem): string {
  return item.title || item.place_name || 'Untitled place'
}

/**
 * What the trip would cost for everyone, built from its places.
 * Shared costs are counted once, and nothing unknown is counted as zero.
 */
export default function TripCostSummary({
  places,
  profile,
  profileChecked,
  scenarios,
  onScenarioSaved,
}: TripCostSummaryProps) {
  const [estimating, setEstimating] = useState<SavedItem | null>(null)

  const { total, byId } = useMemo(
    () => ({ total: totalForTrip(places, profile, scenarios), byId: new Map(places.map((p) => [p.id, p])) }),
    [places, profile, scenarios]
  )

  if (places.length === 0) return null

  const note = tripTotalNote(total)
  const noStart = profileChecked && profile?.originLatitude == null
  const unpriced = total.unpricedPlaceIds.map((id) => byId.get(id)).filter((p): p is SavedItem => Boolean(p))

  return (
    <section
      id="trip-cost"
      aria-label="Trip cost"
      className="mb-6 rounded-xl border border-gray-200 bg-white p-4 md:p-5"
    >
      <h3 className="text-sm font-semibold text-gray-900">Cost for this trip</h3>

      <p className="mt-2 text-2xl font-semibold tracking-tight text-gray-900">{tripTotalLabel(total)}</p>

      {total.complete && total.perPersonLowPence != null && total.perPersonHighPence != null ? (
        <p className="mt-1 text-sm text-gray-600">
          About {formatPriceRange(total.perPersonLowPence, total.perPersonHighPence)} a person
          {total.partySize > 0 ? `, for ${total.partySize} ${total.partySize === 1 ? 'person' : 'people'}` : ''}.
          {total.confidence === 'estimated' ? ' An estimate, shown as a range.' : ''}
        </p>
      ) : (
        <p className="mt-1 text-sm text-gray-600">
          {total.knownHighPence > 0
            ? 'Not a full total yet. Fill in what is missing and it will add up.'
            : 'Estimate a visit and the plan total builds here.'}
        </p>
      )}

      {note ? <p className="mt-2 text-sm text-gray-700">{note}</p> : null}

      {noStart ? (
        <p className="mt-2 text-sm">
          <Link href="/profile" className="text-accent hover:underline">
            Add your starting point
          </Link>{' '}
          <span className="text-gray-600">so the journey can be worked out.</span>
        </p>
      ) : null}

      {unpriced.length > 0 ? (
        <ul className="mt-3 divide-y divide-gray-100 rounded-lg border border-gray-100">
          {unpriced.slice(0, 5).map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="min-w-0 truncate text-gray-800">{titleOf(item)}</span>
              <button
                type="button"
                onClick={() => setEstimating(item)}
                className="shrink-0 font-medium text-accent hover:underline"
              >
                Estimate my visit
              </button>
            </li>
          ))}
          {unpriced.length > 5 ? (
            <li className="px-3 py-2 text-xs text-gray-500">And {unpriced.length - 5} more.</li>
          ) : null}
        </ul>
      ) : null}

      {total.assumptions.length > 0 ? (
        <details className="mt-3 text-sm text-gray-600">
          <summary className="cursor-pointer text-gray-700">How this is worked out</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {total.assumptions.map((line) => (
              <li key={line}>{line}</li>
            ))}
            <li>Prices are estimates, not live quotes. Check the official site before you book.</li>
          </ul>
        </details>
      ) : (
        <p className="mt-3 text-xs text-gray-500">Prices are estimates, not live quotes.</p>
      )}

      {estimating ? (
        <EstimateVisitModal
          item={estimating}
          onClose={() => setEstimating(null)}
          onSaved={(itemId, input) => {
            onScenarioSaved?.(itemId, input)
          }}
        />
      ) : null}
    </section>
  )
}
