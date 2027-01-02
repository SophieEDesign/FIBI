'use client'

import { displayExperienceTitle } from '@/lib/utils'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import AddTripCostModal from '@/components/AddTripCostModal'
import EstimateVisitModal from '@/components/EstimateVisitModal'
import { formatPriceRange } from '@/lib/costing/currency'
import { priceSavedItem } from '@/lib/costing/saved-filter'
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

function EstimateIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 7h8M8 12h3M13 12h3M8 16h3M13 16h3" />
    </svg>
  )
}

interface TripCostSummaryProps {
  places: SavedItem[]
  profile: TravelProfile | null
  profileChecked: boolean
  scenarios: Record<string, StoredScenarioLike>
  /** Keep the trip total in sync when an estimate is saved in the modal. */
  onScenarioSaved?: (itemId: string, input: CostEstimateInput) => void
  /** When set, trip-level lines (flights, travel between places) can be added. */
  itineraryId?: string | null
  /** Start expanded. Production stays collapsed so cost is not the main focus. */
  defaultOpen?: boolean
}

function titleOf(item: SavedItem): string {
  return displayExperienceTitle(item)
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
  defaultOpen = false,
}: TripCostSummaryProps) {
  const [estimating, setEstimating] = useState<SavedItem | null>(null)
  const [expenses, setExpenses] = useState<TripExpenseLine[]>([])
  const [costModal, setCostModal] = useState<CostModal>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  /** Cost is useful, not the main thing — start closed like trip notes. */
  const [open, setOpen] = useState(defaultOpen)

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

  const { total, unpricedIds } = useMemo(() => {
    const next = totalForTrip(places, profile, scenarios, expenses)
    return { total: next, unpricedIds: new Set(next.unpricedPlaceIds) }
  }, [places, profile, scenarios, expenses])

  if (places.length === 0) return null

  const note = tripTotalNote(total)
  const travelHint = tripTravelLegNote(total)
  const noStart = profileChecked && profile?.originLatitude == null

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
      className="rounded-2xl border border-[color:var(--border-subtle)] bg-[color:var(--surface-card)] text-[color:var(--text-primary)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-sm font-normal leading-normal text-secondary">Trip cost</h2>
          <p className="text-2xl font-semibold leading-[1.35] tracking-[-0.02em]">{tripTotalLabel(total)}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="min-h-11 rounded-lg text-sm font-medium text-[color:var(--text-link)] hover:text-[color:var(--text-link-hover)] focus-visible:outline-none focus-visible:shadow-[var(--focus-ring)]"
          aria-expanded={open}
        >
          {open ? 'Hide breakdown' : 'See breakdown'}
        </button>
      </div>

      {open ? (
        <div className="border-t border-[color:var(--border-subtle)] px-5 pb-5 pt-2">
          {itineraryId ? (
            <button
              type="button"
              onClick={() => setCostModal({ type: 'manual' })}
              className="min-h-11 text-sm font-medium text-[color:var(--text-link)] hover:underline"
            >
              Add a cost
            </button>
          ) : null}

          {total.complete && total.perPersonLowPence != null && total.perPersonHighPence != null ? (
            <p className="mt-1 text-sm text-secondary">
              About {formatPriceRange(total.perPersonLowPence, total.perPersonHighPence)} a person
              {total.partySize > 0 ? `, for ${total.partySize} ${total.partySize === 1 ? 'person' : 'people'}` : ''}.
              {total.confidence === 'estimated' ? ' An estimate, shown as a range.' : ''}
            </p>
          ) : (
            <p className="mt-1 text-sm text-secondary">
              {total.knownHighPence > 0
                ? 'Not a full total yet. Fill in what is missing and it will add up.'
                : 'Estimate a visit and the plan total builds here.'}
            </p>
          )}

          {note ? <p className="mt-2 text-sm text-[color:var(--text-primary)]">{note}</p> : null}
          {travelHint ? <p className="mt-2 text-sm text-[color:var(--text-primary)]">{travelHint}</p> : null}

          {noStart ? (
            <p className="mt-2 text-sm">
              <Link href="/profile" className="text-[color:var(--text-link)] hover:underline">
                Add your starting point
              </Link>{' '}
              <span className="text-secondary">so the journey can be worked out.</span>
            </p>
          ) : null}

          <div className="mt-4">
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-secondary">Places</p>
            <ul className="divide-y divide-[color:var(--border-subtle)] rounded-lg border border-[color:var(--border-subtle)]">
              {places.slice(0, 5).map((item) => {
                const needsEstimate = unpricedIds.has(item.id)
                const price = priceSavedItem(item, profile, scenarios[item.id] ?? null, null)
                const pricedLabel =
                  !needsEstimate && price.estimate.complete && price.estimate.totalLowPence != null && price.estimate.totalHighPence != null
                    ? formatPriceRange(price.estimate.totalLowPence, price.estimate.totalHighPence)
                    : null
                return (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    <span className="min-w-0 max-w-full truncate text-[color:var(--text-primary)]">{titleOf(item)}</span>
                    <button
                      type="button"
                      onClick={() => setEstimating(item)}
                      className={`inline-flex shrink-0 items-center gap-1.5 font-medium ${
                        pricedLabel ? 'text-[color:var(--text-primary)] hover:text-[color:var(--text-link)]' : 'text-[color:var(--text-link)] hover:underline'
                      }`}
                      aria-label={pricedLabel ? `Edit estimate for ${titleOf(item)}` : `Estimate visit to ${titleOf(item)}`}
                    >
                      {pricedLabel ? (
                        pricedLabel
                      ) : (
                        <>
                          <EstimateIcon />
                          Estimate my visit
                        </>
                      )}
                    </button>
                  </li>
                )
              })}
              {places.length > 5 ? (
                <li className="px-3 py-2 text-xs text-secondary">And {places.length - 5} more.</li>
              ) : null}
            </ul>
          </div>

          {itineraryId && legs.length > 0 ? (
            <div className="mt-4">
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-secondary">
                Travel between places
              </p>
              <ul className="divide-y divide-[color:var(--border-subtle)] rounded-lg border border-[color:var(--border-subtle)]">
                {legs.map((leg) => (
                  <li key={leg.key} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    <span className="min-w-0 max-w-full truncate text-[color:var(--text-primary)]">
                      {leg.fromTitle} → {leg.toTitle}
                      {leg.expense ? (
                        <span className="ml-2 text-secondary">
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
                          className="text-secondary hover:underline"
                        >
                          Remove
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setCostModal({ type: 'travel_leg', leg })}
                        className="font-medium text-[color:var(--text-link)] hover:underline"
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
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-secondary">Other costs</p>
              <ul className="divide-y divide-[color:var(--border-subtle)] rounded-lg border border-[color:var(--border-subtle)]">
                {manuals.map((line) => (
                  <li key={line.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    <span className="min-w-0 max-w-full truncate text-[color:var(--text-primary)]">
                      {line.label}
                      <span className="ml-2 text-secondary">
                        {formatPriceRange(line.amountLowPence, line.amountHighPence)}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={removingId === line.id}
                      onClick={() => void removeExpense(line.id)}
                      className="shrink-0 text-secondary hover:underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {total.assumptions.length > 0 ? (
            <details className="mt-3 text-sm text-secondary">
              <summary className="cursor-pointer text-[color:var(--text-primary)]">How this is worked out</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {total.assumptions.map((line) => (
                  <li key={line}>{line}</li>
                ))}
                <li>Prices are estimates, not live quotes. Check the official site before you book.</li>
              </ul>
            </details>
          ) : (
            <p className="mt-3 text-xs text-secondary">Prices are estimates, not live quotes.</p>
          )}
        </div>
      ) : null}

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
