import type { SupabaseClient } from '@supabase/supabase-js'
import type { SavedItem } from '@/types/database'
import { UNPLANNED_DAY, itemDayKey, sortTripPlacesByDay, type TripDayKey } from '@/lib/trip-days'

type SetItems = (updater: (prev: SavedItem[]) => SavedItem[]) => void

/**
 * Remove a place from its trip. Keeps the saved place; clears trip, board order, and day.
 * Pass remainingOrdered (other places still on the trip) to renumber trip_position.
 */
export async function removePlaceFromTrip(opts: {
  supabase: SupabaseClient
  itemId: string
  remainingOrdered?: SavedItem[]
}): Promise<{ error: Error | null }> {
  const { supabase, itemId, remainingOrdered } = opts
  try {
    const { error } = await supabase
      .from('saved_items')
      .update({ itinerary_id: null, trip_position: null, planned_date: null })
      .eq('id', itemId)
    if (error) {
      return { error: new Error(error.message) }
    }

    if (remainingOrdered && remainingOrdered.length > 0) {
      const { error: posError } = await persistTripPositions(supabase, remainingOrdered)
      if (posError) return { error: posError }
    }
    return { error: null }
  } catch (err) {
    return { error: err instanceof Error ? err : new Error('Failed to remove from trip') }
  }
}

/** Persist trip_position for a full ordered list of trip places. Batched with Promise.all. */
export async function persistTripPositions(
  supabase: SupabaseClient,
  ordered: SavedItem[]
): Promise<{ error: Error | null }> {
  try {
    const results = await Promise.all(
      ordered.map((item, i) =>
        supabase.from('saved_items').update({ trip_position: i }).eq('id', item.id)
      )
    )
    const failed = results.find((r) => r.error)
    if (failed?.error) {
      return { error: new Error(failed.error.message) }
    }
    return { error: null }
  } catch (err) {
    return { error: err instanceof Error ? err : new Error('Failed to save order') }
  }
}

/**
 * Assign or clear planned_date. Clearing a day keeps the place on the trip.
 * Does not write deprecated status JSON.
 */
export async function assignPlannedDate(opts: {
  supabase: SupabaseClient
  items: SavedItem[]
  setItems: SetItems
  itemId: string
  dateStr: string | null
  itineraryId: string
  onError?: () => void
}): Promise<void> {
  const { supabase, items, setItems, itemId, dateStr, itineraryId, onError } = opts
  const tripItems = sortTripPlacesByDay(items.filter((i) => i.itinerary_id === itineraryId))
  const target = tripItems.find((i) => i.id === itemId)
  if (!target) return

  // Rebuild order: move item into the target day's end (or unplanned), renumber trip_position
  const without = tripItems.filter((i) => i.id !== itemId)
  const updated: SavedItem = {
    ...target,
    planned_date: dateStr,
    itinerary_id: itineraryId,
  }

  const nextOrdered = insertIntoDayOrder(without, updated, dateStr)

  setItems((prev) =>
    prev.map((it) => {
      if (it.id === itemId) {
        return {
          ...it,
          planned_date: dateStr,
          itinerary_id: itineraryId,
          trip_position: nextOrdered.findIndex((r) => r.id === itemId),
        }
      }
      const pos = nextOrdered.findIndex((r) => r.id === it.id)
      if (pos === -1) return it
      return { ...it, trip_position: pos }
    })
  )

  try {
    const { error } = await supabase
      .from('saved_items')
      .update({
        planned_date: dateStr,
        itinerary_id: itineraryId,
        trip_position: nextOrdered.findIndex((r) => r.id === itemId),
      })
      .eq('id', itemId)
    if (error) throw error

    const { error: posError } = await persistTripPositions(supabase, nextOrdered)
    if (posError) throw posError
  } catch (err) {
    console.error('Error assigning planned date:', err)
    onError?.()
  }
}

function insertIntoDayOrder(
  without: SavedItem[],
  item: SavedItem,
  dateStr: string | null
): SavedItem[] {
  const dayKey: TripDayKey = dateStr ? dateStr.slice(0, 10) : UNPLANNED_DAY
  const result: SavedItem[] = []
  let inserted = false

  // Group by day in sorted order, insert item at end of its day bucket
  const sorted = sortTripPlacesByDay(without)
  let i = 0
  while (i < sorted.length) {
    const key = itemDayKey(sorted[i])
    if (!inserted && shouldInsertDayBefore(dayKey, key)) {
      result.push(item)
      inserted = true
    }
    // Flush this day's items
    const currentKey = key
    while (i < sorted.length && itemDayKey(sorted[i]) === currentKey) {
      result.push(sorted[i])
      i++
    }
    if (!inserted && currentKey === dayKey) {
      result.push(item)
      inserted = true
    }
  }
  if (!inserted) result.push(item)
  return result
}

function shouldInsertDayBefore(newKey: TripDayKey, existingKey: TripDayKey): boolean {
  if (newKey === UNPLANNED_DAY) return false
  if (existingKey === UNPLANNED_DAY) return true
  return newKey < existingKey
}

/** Reorder within the full trip list by index (Board moodboard). */
export async function reorderTripPlaces(opts: {
  supabase: SupabaseClient
  tripPlacesOrdered: SavedItem[]
  setItems: SetItems
  itemId: string
  newIndex: number
  onError?: () => void
}): Promise<void> {
  const { supabase, tripPlacesOrdered, setItems, itemId, newIndex, onError } = opts
  if (newIndex < 0) return
  const oldIndex = tripPlacesOrdered.findIndex((i) => i.id === itemId)
  if (oldIndex === -1 || oldIndex === newIndex) return

  const reordered = [...tripPlacesOrdered]
  const [removed] = reordered.splice(oldIndex, 1)
  reordered.splice(newIndex, 0, removed)

  setItems((prev) =>
    prev.map((it) => {
      const pos = reordered.findIndex((r) => r.id === it.id)
      if (pos === -1) return it
      return { ...it, trip_position: pos }
    })
  )

  const { error } = await persistTripPositions(supabase, reordered)
  if (error) {
    console.error('Error reordering trip places:', error)
    onError?.()
  }
}

/**
 * Move a place onto a day (or unplanned) and/or reorder within that day.
 * overItemId: when dropping onto another place, insert before/after that place in the target day.
 */
export async function movePlaceToDay(opts: {
  supabase: SupabaseClient
  items: SavedItem[]
  setItems: SetItems
  itineraryId: string
  itemId: string
  targetDay: TripDayKey
  overItemId?: string | null
  onError?: () => void
}): Promise<void> {
  const { supabase, items, setItems, itineraryId, itemId, targetDay, overItemId, onError } = opts
  const dateStr = targetDay === UNPLANNED_DAY ? null : targetDay
  const tripItems = sortTripPlacesByDay(items.filter((i) => i.itinerary_id === itineraryId))
  const moving = tripItems.find((i) => i.id === itemId)
  if (!moving) return

  const without = tripItems.filter((i) => i.id !== itemId)
  const updated: SavedItem = { ...moving, planned_date: dateStr, itinerary_id: itineraryId }

  // Build target day list and insert at the right index
  const dayItems = without.filter((i) => itemDayKey(i) === targetDay)
  const otherItems = without.filter((i) => itemDayKey(i) !== targetDay)

  let insertAt = dayItems.length
  if (overItemId) {
    const idx = dayItems.findIndex((i) => i.id === overItemId)
    if (idx !== -1) insertAt = idx
  }
  dayItems.splice(insertAt, 0, updated)

  // Rebuild full order: other days in sorted order with this day replaced
  const allDays = new Set<TripDayKey>([
    ...otherItems.map(itemDayKey),
    targetDay,
  ])
  const dayOrder = [...allDays].sort((a, b) => {
    if (a === UNPLANNED_DAY) return 1
    if (b === UNPLANNED_DAY) return -1
    return a < b ? -1 : a > b ? 1 : 0
  })

  const nextOrdered: SavedItem[] = []
  for (const key of dayOrder) {
    if (key === targetDay) nextOrdered.push(...dayItems)
    else nextOrdered.push(...otherItems.filter((i) => itemDayKey(i) === key))
  }

  setItems((prev) =>
    prev.map((it) => {
      const pos = nextOrdered.findIndex((r) => r.id === it.id)
      if (pos === -1) return it
      if (it.id === itemId) {
        return { ...it, planned_date: dateStr, itinerary_id: itineraryId, trip_position: pos }
      }
      return { ...it, trip_position: pos }
    })
  )

  try {
    const { error } = await supabase
      .from('saved_items')
      .update({
        planned_date: dateStr,
        itinerary_id: itineraryId,
        trip_position: nextOrdered.findIndex((r) => r.id === itemId),
      })
      .eq('id', itemId)
    if (error) throw error
    const { error: posError } = await persistTripPositions(supabase, nextOrdered)
    if (posError) throw posError
  } catch (err) {
    console.error('Error moving place to day:', err)
    onError?.()
  }
}
