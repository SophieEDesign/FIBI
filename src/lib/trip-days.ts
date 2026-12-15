import type { SavedItem } from '@/types/database'

export const UNPLANNED_DAY = 'unplanned'

export type TripDayKey = string // 'YYYY-MM-DD' or UNPLANNED_DAY

export interface TripDayTab {
  key: TripDayKey
  label: string
  count: number
}

function parseLocalDay(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0)
}

function formatDayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Inclusive list of YYYY-MM-DD keys from trip start to end. Empty if either missing or end < start. */
export function tripDayKeys(startDate: string | null | undefined, endDate: string | null | undefined): string[] {
  if (!startDate || !endDate) return []
  const start = parseLocalDay(startDate.slice(0, 10))
  const end = parseLocalDay(endDate.slice(0, 10))
  if (end < start) return []
  const keys: string[] = []
  const cursor = new Date(start)
  while (cursor <= end) {
    keys.push(formatDayKey(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return keys
}

export function itemDayKey(item: SavedItem): TripDayKey {
  return item.planned_date ? item.planned_date.slice(0, 10) : UNPLANNED_DAY
}

export function dayLabel(key: TripDayKey): string {
  if (key === UNPLANNED_DAY) return 'Not planned yet'
  return parseLocalDay(key).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

/** Sort: planned days ascending, unplanned last; within a day by trip_position then created_at. */
export function sortTripPlacesByDay(items: SavedItem[]): SavedItem[] {
  return [...items].sort((a, b) => {
    const ka = itemDayKey(a)
    const kb = itemDayKey(b)
    if (ka !== kb) {
      if (ka === UNPLANNED_DAY) return 1
      if (kb === UNPLANNED_DAY) return -1
      return ka < kb ? -1 : 1
    }
    const pa = a.trip_position ?? 999999
    const pb = b.trip_position ?? 999999
    if (pa !== pb) return pa - pb
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  })
}

export function bucketByDay(items: SavedItem[]): Map<TripDayKey, SavedItem[]> {
  const map = new Map<TripDayKey, SavedItem[]>()
  for (const item of sortTripPlacesByDay(items)) {
    const key = itemDayKey(item)
    const list = map.get(key)
    if (list) list.push(item)
    else map.set(key, [item])
  }
  return map
}

/** Tabs for Plan view: trip range days + unplanned (+ any out-of-range planned dates). */
export function buildPlanDayTabs(
  items: SavedItem[],
  startDate: string | null | undefined,
  endDate: string | null | undefined
): TripDayTab[] {
  const range = tripDayKeys(startDate, endDate)
  const buckets = bucketByDay(items)
  const tabs: TripDayTab[] = range.map((key) => ({
    key,
    label: dayLabel(key),
    count: buckets.get(key)?.length ?? 0,
  }))

  // Include planned dates that fall outside the trip range
  for (const key of buckets.keys()) {
    if (key === UNPLANNED_DAY) continue
    if (!range.includes(key)) {
      tabs.push({ key, label: dayLabel(key), count: buckets.get(key)?.length ?? 0 })
    }
  }
  tabs.sort((a, b) => {
    if (a.key === UNPLANNED_DAY) return 1
    if (b.key === UNPLANNED_DAY) return -1
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0
  })

  const unplannedCount = buckets.get(UNPLANNED_DAY)?.length ?? 0
  tabs.push({ key: UNPLANNED_DAY, label: dayLabel(UNPLANNED_DAY), count: unplannedCount })
  return tabs
}

export function validateTripDates(
  start: string | null | undefined,
  end: string | null | undefined
): string | null {
  if (!start || !end) return null
  if (parseLocalDay(end.slice(0, 10)) < parseLocalDay(start.slice(0, 10))) {
    return 'End date should be on or after the start.'
  }
  return null
}

/** Droppable id helpers for Plan DnD */
export function dayDropId(dayKey: TripDayKey): string {
  return dayKey === UNPLANNED_DAY ? 'unplanned' : `day-${dayKey}`
}

export function parseDayDropId(overId: string): TripDayKey | null {
  if (overId === 'unplanned') return UNPLANNED_DAY
  if (overId.startsWith('day-')) return overId.slice(4)
  return null
}
