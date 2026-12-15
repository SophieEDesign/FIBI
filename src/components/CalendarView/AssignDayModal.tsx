'use client'

import { useEffect } from 'react'
import type { SavedItem } from '@/types/database'
import { displayExperienceTitle } from '@/lib/utils'
import { UNPLANNED_DAY, type TripDayKey, type TripDayTab } from '@/lib/trip-days'

interface AssignDayModalProps {
  item: SavedItem
  dayTabs: TripDayTab[]
  currentDay: TripDayKey
  onAssign: (dayKey: TripDayKey) => void
  onClose: () => void
  onRequestEditDates?: () => void
  saving?: boolean
}

/**
 * Bottom sheet (mobile) / centered dialog (desktop) to put a place on a trip day.
 */
export default function AssignDayModal({
  item,
  dayTabs,
  currentDay,
  onAssign,
  onClose,
  onRequestEditDates,
  saving = false,
}: AssignDayModalProps) {
  const title = displayExperienceTitle(item)
  const plannedDays = dayTabs.filter((tab) => tab.key !== UNPLANNED_DAY)
  const unplannedTab = dayTabs.find((tab) => tab.key === UNPLANNED_DAY)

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-day-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-md max-h-[85vh] overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl flex flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 py-3 sm:px-5 shrink-0">
          <div className="min-w-0">
            <h2 id="assign-day-title" className="text-lg font-semibold text-charcoal">
              Choose a day
            </h2>
            <p className="mt-0.5 text-sm text-secondary truncate">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
        </div>

        <div className="overflow-y-auto px-3 py-3 sm:px-4 space-y-1.5">
          {plannedDays.length === 0 ? (
            <div className="px-2 py-4 text-center space-y-3">
              <p className="text-sm text-secondary">Set trip dates first to plan day by day.</p>
              {onRequestEditDates && (
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onRequestEditDates()
                  }}
                  className="inline-flex items-center justify-center px-4 py-2 rounded-full bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors"
                >
                  Set trip dates
                </button>
              )}
            </div>
          ) : (
            plannedDays.map((tab) => {
              const selected = currentDay === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  disabled={saving}
                  onClick={() => onAssign(tab.key)}
                  className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-3 text-left transition-colors ${
                    selected
                      ? 'bg-sky-50 border border-sky-300 text-charcoal'
                      : 'border border-transparent hover:bg-gray-50 text-charcoal'
                  } disabled:opacity-60`}
                >
                  <span className="text-sm font-medium">{tab.label}</span>
                  <span className="text-xs text-secondary shrink-0">
                    {selected ? 'Current' : tab.count > 0 ? `${tab.count}` : ''}
                  </span>
                </button>
              )
            })
          )}

          {unplannedTab && (
            <>
              <div className="border-t border-gray-100 my-2" />
              <button
                type="button"
                disabled={saving || currentDay === UNPLANNED_DAY}
                onClick={() => onAssign(UNPLANNED_DAY)}
                className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-3 text-left transition-colors ${
                  currentDay === UNPLANNED_DAY
                    ? 'bg-gray-50 border border-gray-200 text-charcoal'
                    : 'border border-transparent hover:bg-gray-50 text-charcoal'
                } disabled:opacity-60`}
              >
                <span className="text-sm font-medium">Not planned yet</span>
                <span className="text-xs text-secondary shrink-0">
                  {currentDay === UNPLANNED_DAY ? 'Current' : unplannedTab.count > 0 ? `${unplannedTab.count}` : ''}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
