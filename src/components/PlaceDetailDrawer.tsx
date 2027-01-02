'use client'

import { useEffect, useState, useRef } from 'react'
import { SavedItem } from '@/types/database'
import { displayExperienceTitle } from '@/lib/utils'
import { getProxiedImageUrl } from '@/lib/image-proxy'
import Link from 'next/link'
import LinkPreview from '@/components/LinkPreview'
import { createClient } from '@/lib/supabase/client'
import { removePlaceFromTrip } from '@/lib/trip-place-writes'

interface PlaceDetailDrawerProps {
  item: SavedItem
  onClose: () => void
  onItemUpdate?: (item: SavedItem) => void
  /** Other places still on this trip, in board order — used to renumber after remove. */
  tripPlacesRemaining?: SavedItem[]
  isMobile: boolean
  readOnly?: boolean
}

export default function PlaceDetailDrawer({
  item,
  onClose,
  onItemUpdate,
  tripPlacesRemaining,
  isMobile,
  readOnly = false,
}: PlaceDetailDrawerProps) {
  const [notesValue, setNotesValue] = useState(item.notes ?? '')
  const [visited, setVisited] = useState(Boolean(item.visited))
  const [savingNotes, setSavingNotes] = useState(false)
  const [removingFromTrip, setRemovingFromTrip] = useState(false)
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const visitedRef = useRef(visited)
  visitedRef.current = visited
  const supabase = createClient()
  const displayTitle = displayExperienceTitle(item)
  const locationStr =
    item.place_name ||
    item.formatted_address ||
    (item.location_city && item.location_country
      ? `${item.location_city}, ${item.location_country}`
      : item.location_city || item.location_country) ||
    null
  const canEdit = !readOnly && !!onItemUpdate
  const onTrip = Boolean(item.itinerary_id)

  useEffect(() => {
    setNotesValue(item.notes ?? '')
    setVisited(Boolean(item.visited))
  }, [item.id, item.notes, item.visited])

  const saveNotes = async (value: string) => {
    if (!canEdit) return
    setSavingNotes(true)
    try {
      const { error } = await supabase
        .from('saved_items')
        .update({ notes: value || null })
        .eq('id', item.id)
      if (error) throw error
      // Keep local visited so a notes save does not wipe a just-toggled cross-off.
      onItemUpdate?.({ ...item, notes: value || null, visited: visitedRef.current })
    } catch (err) {
      console.error('Error saving notes:', err)
    } finally {
      setSavingNotes(false)
    }
  }

  const handleNotesChange = (value: string) => {
    setNotesValue(value)
    if (!canEdit) return
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
    saveTimeoutRef.current = setTimeout(() => saveNotes(value), 500)
  }

  const handleNotesBlur = () => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current)
      saveTimeoutRef.current = null
    }
    if (canEdit) saveNotes(notesValue)
  }

  const handleToggleVisited = async () => {
    if (!canEdit) return
    const next = !visited
    setVisited(next)
    try {
      const { error } = await supabase
        .from('saved_items')
        .update({ visited: next })
        .eq('id', item.id)
      if (error) throw error
      onItemUpdate?.({ ...item, visited: next })
    } catch (err) {
      console.error('Error saving visited:', err)
      setVisited(!next)
    }
  }

  const handleRemoveFromTrip = async () => {
    if (!canEdit || !onTrip || removingFromTrip) return
    if (!confirm('Remove from this trip? It stays in your saved places.')) return

    setRemovingFromTrip(true)
    const remaining =
      tripPlacesRemaining?.filter((p) => p.id !== item.id) ??
      undefined
    const { error } = await removePlaceFromTrip({
      supabase,
      itemId: item.id,
      remainingOrdered: remaining,
    })
    setRemovingFromTrip(false)

    if (error) {
      console.error('Error removing from trip:', error)
      alert("That didn't work. Try again.")
      return
    }

    onItemUpdate?.({
      ...item,
      itinerary_id: null,
      trip_position: null,
      planned_date: null,
    })
    onClose()
  }

  const hasPlatformName = item.platform && item.platform !== 'Other'
  const directionsUrl =
    item.latitude != null && item.longitude != null
      ? `https://www.google.com/maps/dir/?api=1&destination=${item.latitude},${item.longitude}${item.place_id ? `&destination_place_id=${encodeURIComponent(item.place_id)}` : ''}`
      : item.formatted_address || item.place_name
        ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent((item.formatted_address || item.place_name) as string)}`
        : null

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  return (
    <>
      <div
        className="fixed inset-0 bg-black/40 z-40 transition-opacity"
        onClick={onClose}
        aria-hidden
      />
      <div
        className={`fixed z-50 bg-white shadow-xl flex flex-col transition-transform duration-300 ease-out ${
          isMobile
            ? 'inset-x-0 bottom-0 top-[40%] rounded-t-2xl'
            : 'top-0 right-0 bottom-0 w-full max-w-md'
        }`}
      >
        <div className="flex-1 overflow-y-auto relative">
          <div className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="pr-10 min-w-0">
                <h2
                  className={`text-xl font-semibold text-gray-900 ${
                    visited ? 'line-through text-gray-500 decoration-gray-400' : ''
                  }`}
                >
                  {displayTitle}
                </h2>
                {visited ? (
                  <p className="mt-1 text-xs font-medium text-orchid-500">Crossed off — you&apos;ve been</p>
                ) : null}
              </div>
              <button
                onClick={onClose}
                className="absolute top-4 right-4 p-2 text-gray-500 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition-colors"
                aria-label="Close"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            {item.screenshot_url || item.thumbnail_url ? (
              <div className="aspect-video rounded-2xl overflow-hidden bg-gray-100 -mx-1">
                <img
                  src={getProxiedImageUrl(item.screenshot_url || item.thumbnail_url) || ''}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="aspect-video rounded-2xl overflow-hidden bg-gray-100 -mx-1">
                <LinkPreview
                  url={item.url}
                  ogImage={item.thumbnail_url}
                  screenshotUrl={item.screenshot_url}
                  description={item.description}
                  platform={item.platform}
                  placeName={item.place_name}
                  hideLabel
                />
              </div>
            )}
            {locationStr && (
              <div className="flex items-start gap-2">
                <svg
                  className="w-5 h-5 text-gray-400 mt-0.5 flex-shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <p className="text-sm text-gray-700">{locationStr}</p>
              </div>
            )}
            <div>
              <label htmlFor="place-notes" className="block text-sm font-medium text-gray-700 mb-1.5">
                Notes
              </label>
              <textarea
                id="place-notes"
                value={notesValue}
                onChange={(e) => handleNotesChange(e.target.value)}
                onBlur={handleNotesBlur}
                placeholder={canEdit ? 'Add personal notes...' : undefined}
                readOnly={!canEdit}
                rows={4}
                className={`w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-transparent resize-none ${
                  !canEdit ? 'bg-gray-50 text-gray-700 cursor-default' : ''
                }`}
              />
              {canEdit && savingNotes && <p className="text-xs text-gray-500 mt-1">Saving…</p>}
            </div>
          </div>
        </div>
        <div className="border-t border-[color:var(--border-subtle)] p-5 bg-[color:var(--bg-inset)] space-y-3">
          <div
            className="flex items-center gap-1 rounded-full border border-[color:var(--border-subtle)] bg-[color:var(--surface)] p-1"
            role="group"
            aria-label="Place actions"
          >
            {item.url ? (
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                title={hasPlatformName ? `Open on ${item.platform}` : 'Open original post'}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2.5 text-sm font-medium text-[color:var(--text-primary)] hover:bg-[color:var(--bg-inset)]"
              >
                <span className="truncate">{hasPlatformName ? item.platform : 'Open'}</span>
              </a>
            ) : null}
            {directionsUrl ? (
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2.5 text-sm font-medium text-[color:var(--text-primary)] hover:bg-[color:var(--bg-inset)]"
              >
                Go
              </a>
            ) : null}
            {canEdit ? (
              <button
                type="button"
                onClick={handleToggleVisited}
                aria-pressed={visited}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2.5 text-sm font-medium ${
                  visited
                    ? 'bg-orchid-400 text-white'
                    : 'text-[color:var(--text-primary)] hover:bg-[color:var(--bg-inset)]'
                }`}
              >
                {visited ? 'Been' : "I've been"}
              </button>
            ) : visited ? (
              <p className="flex-1 text-center text-sm text-[color:var(--text-secondary)]">Been</p>
            ) : null}
          </div>
          <Link
            href={`/item/${item.id}`}
            className="block text-center text-sm font-medium text-gray-700 hover:text-gray-900"
            onClick={onClose}
          >
            View full details
          </Link>
          {canEdit && onTrip ? (
            <button
              type="button"
              onClick={handleRemoveFromTrip}
              disabled={removingFromTrip}
              className="block w-full text-center text-sm font-medium text-gray-500 hover:text-gray-800 disabled:opacity-50"
            >
              {removingFromTrip ? 'Removing…' : 'Remove from trip'}
            </button>
          ) : null}
        </div>
      </div>
    </>
  )
}
