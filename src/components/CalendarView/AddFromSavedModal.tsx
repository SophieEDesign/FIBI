'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Itinerary, SavedItem } from '@/types/database'
import { displayExperienceTitle } from '@/lib/utils'
import { getProxiedImageUrl } from '@/lib/image-proxy'

interface AddFromSavedModalProps {
  trip: Itinerary
  userId: string
  items: SavedItem[]
  itineraries: Itinerary[]
  onConfirm: (itemIds: string[]) => Promise<void>
  onClose: () => void
}

function locationOf(item: SavedItem): string | null {
  return (
    item.place_name ||
    item.formatted_address ||
    (item.location_city && item.location_country
      ? `${item.location_city}, ${item.location_country}`
      : item.location_city || item.location_country) ||
    null
  )
}

export default function AddFromSavedModal({
  trip,
  userId,
  items,
  itineraries,
  onConfirm,
  onClose,
}: AddFromSavedModalProps) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const closeRef = useRef(onClose)
  const savingRef = useRef(saving)
  closeRef.current = onClose
  savingRef.current = saving

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !savingRef.current) closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [])

  const candidates = useMemo(() => {
    const tripNames = new Map(itineraries.map((t) => [t.id, t.name]))
    return items
      .filter((item) => item.user_id === userId && item.itinerary_id !== trip.id)
      .map((item) => ({
        item,
        title: displayExperienceTitle(item),
        location: locationOf(item),
        otherTrip: item.itinerary_id ? tripNames.get(item.itinerary_id) ?? 'another plan' : null,
      }))
      .sort((a, b) => Number(!!a.otherTrip) - Number(!!b.otherTrip))
  }, [items, itineraries, trip.id, userId])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return candidates
    return candidates.filter(({ item, title, location }) =>
      [title, location, item.location_city, item.location_country, item.formatted_address]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q))
    )
  }, [candidates, query])

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const close = () => {
    if (!saving) onClose()
  }

  const confirm = async () => {
    if (saving || selected.length === 0) return
    setSaving(true)
    try {
      await onConfirm(selected)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-from-saved-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[22px] bg-white shadow-xl sm:rounded-[22px]">
        <div className="shrink-0 space-y-3 border-b border-[color:var(--border-subtle)] px-4 py-4 sm:px-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="add-from-saved-title" className="text-lg font-semibold text-charcoal">
                Add from saved
              </h2>
              <p className="mt-0.5 truncate text-sm text-secondary">Choose places for {trip.name}.</p>
            </div>
            <button
              type="button"
              onClick={close}
              disabled={saving}
              className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-secondary hover:bg-[color:var(--bg-inset)]"
            >
              Close
            </button>
          </div>
          {candidates.length > 0 && (
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your saved places"
              aria-label="Search your saved places"
              className="w-full rounded-xl border border-[color:var(--border-subtle)] bg-white px-3 py-2 text-base text-charcoal focus:outline-none focus:ring-2 focus:ring-sky-400 sm:text-sm"
            />
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4">
          {candidates.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-secondary">
              No other saved places yet. Save a few more and they&apos;ll show here.
            </p>
          ) : visible.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-secondary">Nothing matches that search.</p>
          ) : (
            <ul className="space-y-1.5">
              {visible.map(({ item, title, location, otherTrip }) => {
                const checked = selected.includes(item.id)
                const imageUrl = item.screenshot_url || item.thumbnail_url
                return (
                  <li key={item.id}>
                    <label
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border px-2.5 py-2 transition-colors ${
                        checked
                          ? 'border-accent bg-[color:var(--bg-inset)]'
                          : 'border-transparent hover:bg-[color:var(--bg-inset)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={saving}
                        onChange={() => toggle(item.id)}
                        className="h-4 w-4 shrink-0"
                      />
                      <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                        {imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={getProxiedImageUrl(imageUrl) || imageUrl}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-charcoal">{title}</span>
                        {location && <span className="block truncate text-xs text-secondary">{location}</span>}
                        {otherTrip && (
                          <span className="block truncate text-[11px] text-[color:var(--text-tertiary)]">
                            {checked ? `Moves from ${otherTrip}` : `On ${otherTrip}`}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="shrink-0 border-t border-[color:var(--border-subtle)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={saving || selected.length === 0}
            className="w-full rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent-hover transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving
              ? 'Adding…'
              : selected.length === 0
                ? 'Add to plan'
                : `Add ${selected.length} ${selected.length === 1 ? 'place' : 'places'}`}
          </button>
        </div>
      </div>
    </div>
  )
}
