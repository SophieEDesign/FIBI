'use client'

import { displayExperienceTitle } from '@/lib/utils'
import { useEffect } from 'react'
import SavedItemCostPanel from '@/components/SavedItemCostPanel'
import type { CostEstimateInput } from '@/lib/costing/types'
import type { SavedItem } from '@/types/database'

interface EstimateVisitModalProps {
  item: SavedItem
  onClose: () => void
  onSaved?: (itemId: string, input: CostEstimateInput) => void
}

function titleOf(item: SavedItem): string {
  return displayExperienceTitle({ ...item, title: item.place_name || item.title })
}

/**
 * Estimate a visit without leaving the trip.
 * Starts from travel profile, directory pricing, and a live road distance when available.
 */
export default function EstimateVisitModal({ item, onClose, onSaved }: EstimateVisitModalProps) {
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
      aria-labelledby="estimate-visit-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-gray-100 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 id="estimate-visit-title" className="truncate text-lg font-semibold text-gray-900">
              Estimate my visit
            </h2>
            <p className="mt-0.5 truncate text-sm text-gray-600">{titleOf(item)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <SavedItemCostPanel
            itemId={item.id}
            title={titleOf(item)}
            source={{
              latitude: item.latitude,
              longitude: item.longitude,
              experience_kind: item.experience_kind,
              experience_id: item.experience_id ?? null,
              experience_occurrence_id: item.experience_occurrence_id ?? null,
            }}
            onSaved={(input) => onSaved?.(item.id, input)}
          />
        </div>
      </div>
    </div>
  )
}
