import { isExperienceCategory, type ExperienceCategory } from '@/lib/discover/types'
import { displayExperienceTitle } from '@/lib/utils'

const EXPERIENCE_CARD_LABELS: Record<ExperienceCategory, string> = {
  day_out: 'Day out',
  attraction: 'Attraction',
  restaurant: 'Food and drink',
  activity: 'Activity',
  event: 'Event',
  festival: 'Festival',
  concert: 'Concert',
  sport: 'Sport',
  weekend_break: 'Weekend break',
  holiday: 'Holiday',
  experience: 'Experience',
  places_to_stay: 'Place to stay',
}

const EVENT_CATEGORIES = new Set(['festival', 'event', 'concert'])

/** Card title with ticket-vendor and similar catalogue noise removed. */
export function boardPlaceTitle(item: {
  title?: string | null
  place_name?: string | null
  url?: string | null
}): string {
  const raw = (item.title || item.place_name || '').trim()
  const cleaned = raw
    .replace(/\s*[-–—]\s*Official ticket vendors\b.*$/i, '')
    .replace(/\s*[-–—]\s*Sagrada Familia$/i, '')
    .trim()
  if (cleaned) return cleaned
  return displayExperienceTitle(item)
}

/** Human label for a saved-item or experience category. */
export function boardCategoryLabel(category: string | null | undefined): string | undefined {
  const value = category?.trim()
  if (!value || value.toLowerCase() === 'other') return undefined
  if (isExperienceCategory(value)) return EXPERIENCE_CARD_LABELS[value]
  const spaced = value.replace(/_/g, ' ')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

export function isBoardEventCategory(category: string | null | undefined): boolean {
  return EVENT_CATEGORIES.has((category || '').trim().toLowerCase())
}
