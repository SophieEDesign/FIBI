import { isBrandAssetUrl } from '@/lib/brand-assets'
import type { Itinerary, SavedItem } from '@/types/database'

export type TripBoardStatus = 'to_plan' | 'planned' | 'been' | 'shared' | 'someday'

export type TripBoardFilter = 'all' | 'boards' | 'trips' | 'shared'

export function tripPlaces(itineraryId: string, items: SavedItem[]): SavedItem[] {
  return items.filter((i) => i.itinerary_id === itineraryId)
}

/**
 * A short place label for a plan card.
 * City and country are only joined when they belong to the same stop.
 * Boards that span several cities use the given region, such as "Europe".
 */
export function tripLocationHint(places: SavedItem[], region?: string | null): string | null {
  const regionLabel = region?.trim()
  if (regionLabel) return regionLabel

  const cities = new Set<string>()
  const countries = new Set<string>()
  const pairs = new Map<string, number>()

  for (const place of places) {
    const city = place.location_city?.trim()
    const country = place.location_country?.trim()
    if (city) cities.add(city)
    if (country) countries.add(country)
    if (city && country) {
      const pair = `${city}, ${country}`
      pairs.set(pair, (pairs.get(pair) || 0) + 1)
    }
  }

  if (cities.size > 1) return null

  const topPair = [...pairs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  if (topPair) return topPair
  return [...cities][0] || (countries.size === 1 ? [...countries][0] : null)
}

/** Event dates when known, otherwise a "usually held" note. */
export function formatPlaceWhen(
  start: string | null | undefined,
  end: string | null | undefined,
  recurrenceNote?: string | null
): string | null {
  const dated = formatTripDates(start, end)
  if (dated) return dated
  const note = recurrenceNote?.trim()
  if (!note || /^check dates$/i.test(note)) return null
  if (!/usually/i.test(note)) return null
  return note
}

export const TRIP_COVER_GRADIENT =
  'bg-[linear-gradient(135deg,var(--indigo-700)_0%,var(--sky-800)_55%,var(--orchid-700)_100%)]'

function placeOrder(a: SavedItem, b: SavedItem): number {
  const pa = a.trip_position ?? Number.MAX_SAFE_INTEGER
  const pb = b.trip_position ?? Number.MAX_SAFE_INTEGER
  if (pa !== pb) return pa - pb
  return (a.created_at || '').localeCompare(b.created_at || '')
}

/**
 * The plan's own cover, or the first real photo from its places.
 * `unusableCovers` holds uploaded copies of brand images found by checksum.
 */
export function tripCoverUrl(
  itinerary: Pick<Itinerary, 'cover_image_url'>,
  places: SavedItem[],
  unusableCovers?: ReadonlySet<string>
): string | null {
  const usable = (url: string | null | undefined): url is string =>
    !!url?.trim() && !isBrandAssetUrl(url) && !unusableCovers?.has(url)
  if (usable(itinerary.cover_image_url)) return itinerary.cover_image_url
  for (const place of [...places].sort(placeOrder)) {
    if (usable(place.screenshot_url)) return place.screenshot_url
    if (usable(place.thumbnail_url)) return place.thumbnail_url
  }
  return null
}

/** "Trip" once dates are set, otherwise "Board", matching the Plans filters. */
export function planTypeLabel(itinerary: Pick<Itinerary, 'start_date' | 'end_date'>): 'Trip' | 'Board' {
  return itinerary.start_date || itinerary.end_date ? 'Trip' : 'Board'
}

export function hasInvertedDates(start: string | null | undefined, end: string | null | undefined): boolean {
  return !!start && !!end && end.slice(0, 10) < start.slice(0, 10)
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
      startDay.getFullYear() === endDay.getFullYear() && endDay > startDay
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
