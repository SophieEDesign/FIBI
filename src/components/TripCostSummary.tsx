'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import AddTripCostModal from '@/components/AddTripCostModal'
import EstimateVisitModal from '@/components/EstimateVisitModal'
import { formatPriceRange } from '@/lib/costing/currency'
import type { CostEstimateInput } from '@/lib/costing/types'
import type { StoredScenarioLike } from '@/lib/costing/saved-item'
import {
  buildTravelLegs,
  manualExpenses,
  type TripExpenseLine,
  type TripTravelLeg,
} from '@/lib/costing/trip-expenses'
import { totalForTrip } from '@/lib/costing/trip-places'
import { tripTotalLabel, tripTotalNote, tripTravelLegNote } from '@/lib/costing/trip-total'
import type { TravelProfile } from '@/lib/travel-profile'
import type { SavedItem } from '@/types/database'

interface TripCostSummaryProps {
  places: SavedItem[]
  profile: TravelProfile | null
  profileChecked: boolean
  scenarios: Record<string, StoredScenarioLike>
  /** Keep the trip total in sync when an estimate is saved in the modal. */
  onScenarioSaved?: (itemId: string, input: CostEstimateInput) => void
  /** When set, trip-level lines (flights, travel between places) can be added. */
  itineraryId?: string | null
}

function titleOf(item: SavedItem): string {
  return item.title || item.place_name || 'Untitled place'
}

type CostModal =
  | null
  | { type: 'manual' }
  | { type: 'travel_leg'; leg: TripTravelLeg }

/**
 * What the trip would cost for everyone, built from its places,
 * travel between them, and any trip-wide lines you add (flights and so on).
 */
export default function TripCostSummary({
  places,
  profile,
  profileChecked,
  scenarios,
  onScenarioSaved,
  itineraryId = null,
}: TripCostSummaryProps) {
  const [estimating, setEstimating] = useState<SavedItem | null>(null)
  const [expenses, setExpenses] = useState<TripExpenseLine[]>([])
  const [costModal, setCostModal] = useState<CostModal>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)

  const loadExpenses = useCallback(async () => {
    if (!itineraryId) {
      setExpenses([])
      return
    }
    try {
      const response = await fetch(`/api/itinerary/${encodeURIComponent(itineraryId)}/expenses`)
      if (!response.ok) return
      const data = await response.json()
      const list = Array.isArray(data.expenses) ? data.expenses : []
      setExpenses(list.map((row: TripExpenseLine) => row))
    } catch {
      // Table may not exist yet on older projects.
    }
  }, [itineraryId])

  useEffect(() => {
    void loadExpenses()
  }, [loadExpenses])

  const legs = useMemo(() => buildTravelLegs(places, expenses, profile), [places, expenses, profile])
  const manuals = useMemo(() => manualExpenses(expenses), [expenses])

  const { total, byId } = useMemo(
    () => ({
      total: totalForTrip(places, profile, scenarios, expenses),
      byId: new Map(places.map((p) => [p.id, p])),
    }),
    [places, profile, scenarios, expenses]
  )

  if (places.length === 0) return null

  const note = tripTotalNote(total)
  const travelHint = tripTravelLegNote(total)
  const noStart = profileChecked && profile?.originLatitude == null
  const unpriced = total.unpricedPlaceIds.map((id) => byId.get(id)).filter((p): p is SavedItem => Boolean(p))

  async function removeExpense(expenseId: string) {
    if (!itineraryId) return
    setRemovingId(expenseId)
    try {
      const response = await fetch(
        `/api/itinerary/${encodeURIComponent(itineraryId)}/expenses?expenseId=${encodeURIComponent(expenseId)}`,
        { method: 'DELETE' }
      )
      if (response.ok) {
        setExpenses((prev) => prev.filter((e) => e.id !== expenseId))
      }
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <section
      id="trip-cost"
      aria-label="Trip cost"
      className="mb-6 rounded-xl border border-gray-200 bg-white p-4 md:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900">Cost for this trip</h3>
        {itineraryId ? (
          <button
            type="button"
            onClick={() => setCostModal({ type: 'manual' })}
            className="shrink-0 text-sm font-medium text-accent hover:underline"
          >
            Add a cost
          </button>
        ) : null}
      </div>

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
      {travelHint ? <p className="mt-2 text-sm text-gray-700">{travelHint}</p> : null}

      {noStart ? (
        <p className="mt-2 text-sm">
          <Link href="/profile" className="text-accent hover:underline">
            Add your starting point
          </Link>{' '}
          <span className="text-gray-600">so the journey can be worked out.</span>
        </p>
      ) : null}

      {unpriced.length > 0 ? (
        <div className="mt-4">
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-500">Places</p>
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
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
        </div>
      ) : null}

      {itineraryId && legs.length > 0 ? (
        <div className="mt-4">
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-500">
            Travel between places
          </p>
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
            {legs.map((leg) => (
              <li key={leg.key} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 truncate text-gray-800">
                  {leg.fromTitle} → {leg.toTitle}
                  {leg.expense ? (
                    <span className="ml-2 text-gray-500">
                      {formatPriceRange(leg.expense.amountLowPence, leg.expense.amountHighPence)}
                    </span>
                  ) : null}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {leg.expense ? (
                    <button
                      type="button"
                      disabled={removingId === leg.expense.id}
                      onClick={() => void removeExpense(leg.expense!.id)}
                      className="text-gray-500 hover:underline"
                    >
                      Remove
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setCostModal({ type: 'travel_leg', leg })}
                    className="font-medium text-accent hover:underline"
                  >
                    {leg.expense ? 'Edit' : 'Add a price'}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {itineraryId && manuals.length > 0 ? (
        <div className="mt-4">
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-500">Other costs</p>
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
            {manuals.map((line) => (
              <li key={line.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 truncate text-gray-800">
                  {line.label}
                  <span className="ml-2 text-gray-500">
                    {formatPriceRange(line.amountLowPence, line.amountHighPence)}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={removingId === line.id}
                  onClick={() => void removeExpense(line.id)}
                  className="shrink-0 text-gray-500 hover:underline"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>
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

      {costModal && itineraryId ? (
        <AddTripCostModal
          itineraryId={itineraryId}
          mode={costModal}
          onClose={() => setCostModal(null)}
          onSaved={(expense) => {
            setExpenses((prev) => {
              if (expense.kind === 'travel_leg' && expense.fromSavedItemId && expense.toSavedItemId) {
                const key = `${expense.fromSavedItemId}:${expense.toSavedItemId}`
                return [...prev.filter((e) => !(e.kind === 'travel_leg' && e.fromSavedItemId && e.toSavedItemId && `${e.fromSavedItemId}:${e.toSavedItemId}` === key)), expense]
              }
              return [...prev, expense]
            })
          }}
        />
      ) : null}
    </section>
  )
}
