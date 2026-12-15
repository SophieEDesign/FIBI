'use client'

import { useEffect, useState } from 'react'
import { formatPriceRange, poundsToPence } from '@/lib/costing/currency'
import {
  TRIP_EXPENSE_CATEGORIES,
  defaultLabelForCategory,
  type TripExpenseCategory,
  type TripExpenseLine,
  type TripTravelLeg,
} from '@/lib/costing/trip-expenses'

type Mode =
  | { type: 'manual' }
  | { type: 'travel_leg'; leg: TripTravelLeg }

interface AddTripCostModalProps {
  itineraryId: string
  mode: Mode
  onClose: () => void
  onSaved: (expense: TripExpenseLine) => void
}

/**
 * Add a trip-level cost: a flight (or other manual line), or travel between two places.
 */
export default function AddTripCostModal({ itineraryId, mode, onClose, onSaved }: AddTripCostModalProps) {
  const isLeg = mode.type === 'travel_leg'
  const leg = isLeg ? mode.leg : null

  const [category, setCategory] = useState<TripExpenseCategory>(isLeg ? 'car' : 'flight')
  const [label, setLabel] = useState(
    isLeg && leg ? `Travel: ${leg.fromTitle} to ${leg.toTitle}` : defaultLabelForCategory('flight')
  )
  const [amount, setAmount] = useState(() => {
    if (leg?.expense) return String(leg.expense.amountLowPence / 100)
    if (leg?.suggestedLowPence != null && leg.suggestedHighPence != null) {
      const mid = Math.round((leg.suggestedLowPence + leg.suggestedHighPence) / 2 / 100)
      return String(mid)
    }
    return ''
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [onClose])

  async function save() {
    setError(null)
    const pence = poundsToPence(amount)
    if (pence === 'invalid' || pence == null) {
      setError('Enter an amount, like 120 or 45.50.')
      return
    }

    setSaving(true)
    try {
      const body =
        mode.type === 'travel_leg'
          ? {
              kind: 'travel_leg' as const,
              category,
              label: label.trim() || `Travel: ${mode.leg.fromTitle} to ${mode.leg.toTitle}`,
              amountLowPence: pence,
              amountHighPence: pence,
              fromSavedItemId: mode.leg.fromId,
              toSavedItemId: mode.leg.toId,
              note: mode.leg.suggestedNote,
            }
          : {
              kind: 'manual' as const,
              category,
              label: label.trim() || defaultLabelForCategory(category),
              amountLowPence: pence,
              amountHighPence: pence,
            }

      const response = await fetch(`/api/itinerary/${encodeURIComponent(itineraryId)}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(typeof data.error === 'string' ? data.error : "That didn't work. Try again.")
        return
      }
      onSaved(data.expense as TripExpenseLine)
      onClose()
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setSaving(false)
    }
  }

  function useSuggested() {
    if (leg?.suggestedLowPence == null || leg.suggestedHighPence == null) return
    const mid = Math.round((leg.suggestedLowPence + leg.suggestedHighPence) / 2)
    setAmount((mid / 100).toFixed(mid % 100 === 0 ? 0 : 2))
    setCategory('car')
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-trip-cost-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 id="add-trip-cost-title" className="text-lg font-semibold text-gray-900">
              {isLeg ? 'Travel between places' : 'Add a cost'}
            </h2>
            <p className="mt-0.5 text-sm text-gray-600">
              {isLeg && leg
                ? `${leg.fromTitle} to ${leg.toTitle}`
                : 'Flights and other costs for the whole trip.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
        </div>

        <div className="space-y-4 px-4 py-4 sm:px-5">
          {!isLeg ? (
            <label className="block text-sm">
              <span className="font-medium text-gray-800">Type</span>
              <select
                value={category}
                onChange={(event) => {
                  const next = event.target.value as TripExpenseCategory
                  setCategory(next)
                  if (!label.trim() || TRIP_EXPENSE_CATEGORIES.some((c) => c.label === label)) {
                    setLabel(defaultLabelForCategory(next))
                  }
                }}
                className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-gray-900"
              >
                {TRIP_EXPENSE_CATEGORIES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="block text-sm">
            <span className="font-medium text-gray-800">Label</span>
            <input
              type="text"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={120}
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-gray-900"
            />
          </label>

          <label className="block text-sm">
            <span className="font-medium text-gray-800">Amount</span>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">£</span>
              <input
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-gray-200 py-2 pl-7 pr-3 text-gray-900"
              />
            </div>
          </label>

          {leg?.suggestedLowPence != null && leg.suggestedHighPence != null ? (
            <p className="text-sm text-gray-600">
              Suggested fuel:{' '}
              <button type="button" onClick={useSuggested} className="font-medium text-accent hover:underline">
                {formatPriceRange(leg.suggestedLowPence, leg.suggestedHighPence)}
              </button>
              {leg.suggestedNote ? <span className="block mt-1 text-xs text-gray-500">{leg.suggestedNote}</span> : null}
            </p>
          ) : null}

          {error ? <p className="text-sm text-gray-700">{error}</p> : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}
