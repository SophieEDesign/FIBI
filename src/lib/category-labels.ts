import { CATEGORY_LABELS } from '@/lib/discover/types'

export const EXPERIENCE_KINDS = [
  { value: '', label: 'Not set' },
  { value: 'place', label: 'Place' },
  { value: 'day_out', label: 'Day out' },
  { value: 'attraction', label: 'Attraction' },
  { value: 'activity', label: 'Activity' },
  { value: 'weekend_break', label: 'Weekend break' },
  { value: 'holiday', label: 'Holiday' },
  { value: 'experience', label: 'Experience' },
  { value: 'event', label: 'Event' },
  { value: 'festival', label: 'Festival' },
  { value: 'concert', label: 'Concert' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'sport', label: 'Sport' },
  { value: 'accommodation', label: 'Stay' },
  { value: 'destination', label: 'Destination' },
  { value: 'other', label: 'Other' },
] as const

const KNOWN_LABELS = new Map<string, string>([
  ...Object.entries(CATEGORY_LABELS),
  ...EXPERIENCE_KINDS.filter((kind) => kind.value).map((kind) => [kind.value, kind.label] as [string, string]),
  ['restaurant', CATEGORY_LABELS.restaurant],
  ['places_to_stay', 'Place to stay'],
  ['overnight_stay', 'Overnight stay'],
])

/** Reads `saved_items.category`, which holds either one value or a JSON array of them. */
export function parseCategories(value: string | null | undefined): string[] {
  const raw = value?.trim()
  if (!raw) return []
  if (raw.startsWith('[') || raw.startsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(raw)
      const list = Array.isArray(parsed) ? parsed : [parsed]
      return list.map((entry) => String(entry ?? '').trim()).filter(Boolean)
    } catch {
      // Not JSON, so treat it as a single category.
    }
  }
  return [raw]
}

function labelFor(value: string): string {
  const known = KNOWN_LABELS.get(value)
  if (known) return known
  if (!value.includes('_')) return value
  const spaced = value.replace(/_+/g, ' ').trim()
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : ''
}

/** Options plus any categories already in use that the options don't list. */
export function withUsedCategories(options: string[], used: Iterable<string>, exclude: readonly string[] = []): string[] {
  const seen = new Set<string>([...exclude, ...options])
  const extra: string[] = []
  for (const value of used) {
    if (!value || seen.has(value)) continue
    seen.add(value)
    extra.push(value)
  }
  return [...options, ...extra]
}

/** Readable label for a saved-item category. Custom categories are left as typed. */
export function formatCategoryLabel(value: string | null | undefined): string {
  const [first] = parseCategories(value)
  return first ? labelFor(first) : ''
}
