import type { Itinerary, SavedItem } from '@/types/database'

export type TripBoardStatus = 'to_plan' | 'planned' | 'been' | 'shared' | 'someday'

export type TripBoardFilter = 'all' | 'boards' | 'trips' | 'shared'

export function tripPlaces(itineraryId: string, items: SavedItem[]): SavedItem[] {
  return items.filter((i) => i.itinerary_id === itineraryId)
}

/** Most common city/country from places on the board. */
export function tripLocationHint(places: SavedItem[]): string | null {
  const cityCounts = new Map<string, number>()
  const countryCounts = new Map<string, number>()
  for (const p of places) {
    const city = p.location_city?.trim()
    const country = p.location_country?.trim()
    if (city) cityCounts.set(city, (cityCounts.get(city) || 0) + 1)
    if (country) countryCounts.set(country, (countryCounts.get(country) || 0) + 1)
  }
  const topCity = [...cityCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  const topCountry = [...countryCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  if (topCity && topCountry) return `${topCity}, ${topCountry}`
  return topCity || topCountry || null
}

export function tripCoverUrl(itinerary: Itinerary, places: SavedItem[]): string | null {
  return (
    itinerary.cover_image_url ||
    places[0]?.screenshot_url ||
    places[0]?.thumbnail_url ||
    null
  )
}

function parseDay(dateStr: string): Date {
  // Dates are stored as YYYY-MM-DD; parse as local noon to avoid TZ edge cases
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0)
}

/** en-GB trip dates, e.g. "12 Jun – 15 Jun 2026". Null when neither date is set. */
export function formatTripDates(
  start: string | null | undefined,
  end: string | null | undefined
): string | null {
  const startDay = start ? parseDay(start.slice(0, 10)) : null
  const endDay = end ? parseDay(end.slice(0, 10)) : null
  const full = (d: Date) =>
    d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

  if (startDay && endDay) {
    if (startDay.getTime() === endDay.getTime()) return full(startDay)
    const first =
      startDay.getFullYear() === endDay.getFullYear()
        ? startDay.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
        : full(startDay)
    return `${first} – ${full(endDay)}`
  }
  const only = startDay || endDay
  return only ? full(only) : null
}

export function tripStatus(itinerary: Itinerary): TripBoardStatus {
  const today = new Date()
  today.setHours(12, 0, 0, 0)

  if (itinerary.end_date) {
    const end = parseDay(itinerary.end_date)
    if (end < today) return 'been'
  }
  if (itinerary.start_date || itinerary.end_date) return 'planned'
  if (itinerary.published_at) return 'shared'
  return 'to_plan'
}

export function tripStatusMeta(status: TripBoardStatus): { label: string; className: string } {
  switch (status) {
    case 'been':
      return {
        label: 'Been',
        className: 'bg-[color:var(--status-success-bg)] text-[color:var(--status-success-fg)]',
      }
    case 'planned':
      return {
        label: 'Planned',
        className: 'bg-[color:var(--status-info-bg)] text-[color:var(--status-info-fg)]',
      }
    case 'shared':
      return {
        label: 'Shared',
        className: 'bg-sky-100 text-sky-700',
      }
    case 'someday':
      return {
        label: 'Someday',
        className: 'bg-[color:var(--bg-inset)] text-[color:var(--text-secondary)]',
      }
    default:
      return {
        label: 'Saved for later',
        className: 'bg-orchid-200 text-orchid-600',
      }
  }
}

/** Boards = no dates; Trips = has dates; Shared = not owned by current user (collaborator). */
export function matchesTripFilter(
  itinerary: Itinerary,
  filter: TripBoardFilter,
  currentUserId?: string | null
): boolean {
  if (filter === 'all') return true
  if (filter === 'shared') {
    return !!currentUserId && itinerary.user_id !== currentUserId
  }
  if (filter === 'trips') return !!(itinerary.start_date || itinerary.end_date)
  // boards: inspiration collections without dates
  return !itinerary.start_date && !itinerary.end_date
}
