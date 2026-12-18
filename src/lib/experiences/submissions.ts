import { isSocialPlatformUrl, normalizeOfficialUrl } from '@/lib/experiences/normalize-url'
import type {
  ExperienceScheduleType,
  ExperienceSubmissionKind,
  ExperienceType,
} from '@/types/database'

const VALID_SUBMISSION_KINDS = new Set<ExperienceSubmissionKind>([
  'new_experience',
  'new_occurrence',
  'correction',
])

const VALID_CATEGORIES = new Set([
  'day_out',
  'attraction',
  'restaurant',
  'activity',
  'event',
  'festival',
  'concert',
  'sport',
  'weekend_break',
  'holiday',
  'experience',
  'places_to_stay',
])

const VALID_EXPERIENCE_TYPES = new Set<ExperienceType>([
  'place',
  'venue',
  'event',
  'series',
  'stay',
  'activity',
  'destination',
])

const VALID_SCHEDULES = new Set<ExperienceScheduleType>([
  'permanent',
  'fixed',
  'recurring',
])

export interface SanitizedSubmissionPayload {
  submission_kind: ExperienceSubmissionKind
  target_experience_id: string | null
  venue_experience_id: string | null
  name: string
  summary: string | null
  description: string | null
  category: string
  experience_type: ExperienceType
  where_label: string | null
  venue_name: string | null
  formatted_address: string | null
  city: string | null
  country: string
  latitude: number | null
  longitude: number | null
  google_place_id: string | null
  official_url: string | null
  normalized_official_url: string | null
  booking_url: string | null
  schedule_type: ExperienceScheduleType
  start_date: string | null
  end_date: string | null
  recurrence_note: string | null
  adult_ticket_pence: number | null
  child_ticket_pence: number | null
  parking_pence: number | null
  price_note: string | null
  verification_source_url: string | null
  show_credit: boolean
  credit_display_name: string | null
}

function cleanStr(value: unknown, maxLen = 500): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, maxLen)
}

function cleanHttpUrl(value: unknown, rejectSocial = false): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    if (rejectSocial && isSocialPlatformUrl(trimmed)) return null
    return parsed.toString().slice(0, 1000)
  } catch {
    return null
  }
}

function cleanNonNegativeInt(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.round(n)
}

function cleanDateIso(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null
  return trimmed
}

/**
 * Whitelist and sanitize a community submission payload.
 * Strictly ignores any private saved_items / travel_profiles / cost_scenarios fields
 * (e.g. notes, screenshot_url, planned_date, origin_postcode, fuel_price_pence_per_litre)
 * and rejects social media URLs in official_url.
 */
export function sanitizePublicSubmissionInput(
  raw: Record<string, unknown>
): { ok: true; data: SanitizedSubmissionPayload } | { ok: false; error: string } {
  const name = cleanStr(raw.name, 160)
  if (!name || name.length < 2) {
    return { ok: false, error: 'Add a clear name for this place or event.' }
  }

  const kindRaw = typeof raw.submission_kind === 'string' ? raw.submission_kind : 'new_experience'
  const submission_kind: ExperienceSubmissionKind = VALID_SUBMISSION_KINDS.has(
    kindRaw as ExperienceSubmissionKind
  )
    ? (kindRaw as ExperienceSubmissionKind)
    : 'new_experience'

  const categoryRaw = typeof raw.category === 'string' ? raw.category : 'day_out'
  const category = VALID_CATEGORIES.has(categoryRaw) ? categoryRaw : 'day_out'

  const expTypeRaw = typeof raw.experience_type === 'string' ? raw.experience_type : 'place'
  const experience_type: ExperienceType = VALID_EXPERIENCE_TYPES.has(expTypeRaw as ExperienceType)
    ? (expTypeRaw as ExperienceType)
    : 'place'

  const scheduleRaw = typeof raw.schedule_type === 'string' ? raw.schedule_type : 'permanent'
  const schedule_type: ExperienceScheduleType = VALID_SCHEDULES.has(
    scheduleRaw as ExperienceScheduleType
  )
    ? (scheduleRaw as ExperienceScheduleType)
    : 'permanent'

  if (typeof raw.official_url === 'string' && raw.official_url.trim() && isSocialPlatformUrl(raw.official_url)) {
    return {
      ok: false,
      error: 'Use the official venue or organiser website rather than a social media post.',
    }
  }

  const official_url = cleanHttpUrl(raw.official_url, true)
  const normalized_official_url = official_url ? normalizeOfficialUrl(official_url) : null
  const booking_url = cleanHttpUrl(raw.booking_url, true)
  const verification_source_url = cleanHttpUrl(raw.verification_source_url, true)

  const latNum =
    raw.latitude != null && raw.latitude !== '' && Number.isFinite(Number(raw.latitude))
      ? Number(raw.latitude)
      : null
  const lngNum =
    raw.longitude != null && raw.longitude !== '' && Number.isFinite(Number(raw.longitude))
      ? Number(raw.longitude)
      : null

  const latitude = latNum != null && latNum >= -90 && latNum <= 90 ? latNum : null
  const longitude = lngNum != null && lngNum >= -180 && lngNum <= 180 ? lngNum : null

  const start_date = cleanDateIso(raw.start_date)
  const end_date = cleanDateIso(raw.end_date)
  if (start_date && end_date && end_date < start_date) {
    return { ok: false, error: 'The end date cannot be earlier than the start date.' }
  }

  return {
    ok: true,
    data: {
      submission_kind,
      target_experience_id: cleanStr(raw.target_experience_id, 64),
      venue_experience_id: cleanStr(raw.venue_experience_id, 64),
      name,
      summary: cleanStr(raw.summary, 300),
      description: cleanStr(raw.description, 2000),
      category,
      experience_type,
      where_label: cleanStr(raw.where_label, 160),
      venue_name: cleanStr(raw.venue_name, 160),
      formatted_address: cleanStr(raw.formatted_address, 300),
      city: cleanStr(raw.city, 120),
      country: cleanStr(raw.country, 120) || 'United Kingdom',
      latitude,
      longitude,
      google_place_id: cleanStr(raw.google_place_id, 200),
      official_url,
      normalized_official_url,
      booking_url,
      schedule_type,
      start_date,
      end_date,
      recurrence_note: cleanStr(raw.recurrence_note, 240),
      adult_ticket_pence: cleanNonNegativeInt(raw.adult_ticket_pence),
      child_ticket_pence: cleanNonNegativeInt(raw.child_ticket_pence),
      parking_pence: cleanNonNegativeInt(raw.parking_pence),
      price_note: cleanStr(raw.price_note, 300),
      verification_source_url,
      // Credit is opt-in. A name is only kept when the contributor ticks the box.
      show_credit: raw.show_credit === true && cleanStr(raw.credit_display_name, 40) !== null,
      credit_display_name:
        raw.show_credit === true ? cleanStr(raw.credit_display_name, 40) : null,
    },
  }
}

/**
 * Build a safe prefill query string for `/suggest` from a private SavedItem.
 * Deliberately excludes private notes, screenshot_url, social post URLs, planned_date, and cost scenarios.
 */
export function buildPublicDirectoryPrefillParams(item: {
  title?: string | null
  place_name?: string | null
  location_city?: string | null
  location_country?: string | null
  formatted_address?: string | null
  official_url?: string | null
  url?: string | null
  experience_kind?: string | null
  schedule_type?: string | null
  event_start_date?: string | null
  event_end_date?: string | null
}): URLSearchParams {
  const params = new URLSearchParams()
  const name = (item.place_name || item.title || '').trim()
  if (name) params.set('name', name)
  if (item.location_city?.trim()) params.set('city', item.location_city.trim())
  if (item.location_country?.trim()) params.set('country', item.location_country.trim())
  if (item.formatted_address?.trim()) params.set('address', item.formatted_address.trim())

  const candidateOfficial = item.official_url?.trim() || item.url?.trim() || ''
  if (candidateOfficial && !isSocialPlatformUrl(candidateOfficial)) {
    params.set('official_url', candidateOfficial)
  }

  if (item.experience_kind && ['event', 'festival', 'concert', 'sport'].includes(item.experience_kind)) {
    params.set('experience_type', 'event')
  }
  if (item.schedule_type && ['permanent', 'fixed', 'recurring'].includes(item.schedule_type)) {
    params.set('schedule_type', item.schedule_type)
  }
  if (item.event_start_date) params.set('start_date', item.event_start_date)
  if (item.event_end_date) params.set('end_date', item.event_end_date)

  return params
}
