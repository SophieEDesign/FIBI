import type { ExperienceCategory } from '@/lib/discover/types'

/** Values allowed by the saved_items_experience_kind_check constraint. */
const SAVED_EXPERIENCE_KINDS = new Set([
  'place', 'attraction', 'event', 'festival', 'concert',
  'restaurant', 'sport', 'accommodation', 'destination', 'other',
  'day_out', 'activity', 'weekend_break', 'holiday', 'experience',
])

/** Map a catalogue category onto the kind stored on a saved place. */
export function savedExperienceKind(kind: ExperienceCategory | string | null | undefined): string | null {
  if (!kind) return null
  if (kind === 'places_to_stay' || kind === 'stay') return 'accommodation'
  return SAVED_EXPERIENCE_KINDS.has(kind) ? kind : null
}
