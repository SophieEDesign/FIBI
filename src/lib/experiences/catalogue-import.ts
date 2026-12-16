/**
 * Pure mapper + helpers for the FIBI editorial experience catalogue CSV.
 * Blank prices stay unknown (never free). Occurrences only from sourced dates.
 */

import { isExperienceCategory } from '@/lib/discover/types'
import { normalizeOfficialUrl } from '@/lib/experiences/normalize-url'
import { slugify } from '@/lib/slugify'
import type {
  ExperienceMediaLicense,
  ExperienceOriginSource,
  ExperiencePriceSourceType,
  ExperiencePriceStatus,
  ExperienceScheduleType,
  ExperienceType,
} from '@/types/database'

export type CatalogueCsvRow = Record<string, string>

export type MappedCatalogueOccurrence = {
  occurrence_key: string
  start_date: string
  end_date: string | null
  label: string | null
  official_url: string | null
  booking_url: string | null
  status: 'scheduled'
}

export type MappedCatalogueMediaCandidate = {
  image_search_url: string | null
  image_alt_text: string | null
  image_url: string | null
  photographer_name: string | null
  license_type: string | null
  license_url: string | null
  media_status: 'candidate'
  notes: string | null
}

export type MappedCatalogueExperience = {
  slug: string
  name: string
  category: string
  experience_type: ExperienceType
  region: string | null
  city: string | null
  country: string
  country_code: string | null
  where_label: string | null
  summary: string | null
  description: string | null
  tags: string[]
  suggested_duration: string | null
  schedule_type: ExperienceScheduleType
  start_date: string | null
  end_date: string | null
  recurrence_note: string | null
  official_url: string | null
  normalized_official_url: string | null
  booking_url: string | null
  currency: string
  adult_ticket_pence: number | null
  child_ticket_pence: number | null
  age_free_under: number | null
  age_adult_from: number | null
  parking_pence: number | null
  default_nights: number
  extra_unknown: string[]
  price_note: string | null
  price_status: ExperiencePriceStatus
  price_source: ExperiencePriceSourceType | null
  price_source_url: string | null
  image_search_url: string | null
  image_alt_candidate: string | null
  stay_per_night_pence: number | null
  accommodation_type: string | null
  facilities: string[]
  family_friendly: boolean | null
  adults_only: boolean | null
  pets_allowed: boolean | null
  max_occupancy: number | null
  min_nights: number | null
  seasonal_availability: string | null
  breakfast_included: boolean | null
  breakfast_note: string | null
  additional_fees: string[]
  accessibility_note: string | null
  rate_basis: string | null
  rate_source_url: string | null
  rate_checked_on: string | null
  source_verification: string | null
  image_permission_status: string | null
  booking_checks: string | null
  status: 'draft'
  origin_source: ExperienceOriginSource
  source_attribution: string | null
  occurrence: MappedCatalogueOccurrence | null
  media_candidate: MappedCatalogueMediaCandidate | null
  licensed_media: {
    image_url: string
    alt_text: string | null
    photographer_name: string | null
    license_type: ExperienceMediaLicense
    license_url: string | null
    source_name: string
    source_url: string | null
  } | null
}

const VALID_TYPES = new Set<ExperienceType>([
  'place',
  'venue',
  'event',
  'series',
  'stay',
  'activity',
  'destination',
])

const VALID_SCHEDULES = new Set<ExperienceScheduleType>(['permanent', 'fixed', 'recurring'])

const VALID_LICENSES = new Set<ExperienceMediaLicense>([
  'fibi_owned',
  'public_domain',
  'cc0',
  'cc_by',
  'cc_by_sa',
  'editorial_permission',
  'official_press',
])

const SOURCED_DATE_STATUSES = new Set(['confirmed', 'reported by ticket seller'])

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function cell(row: CatalogueCsvRow, key: string): string {
  const raw = row[key]
  if (raw == null) return ''
  return String(raw).replace(/^\uFEFF/, '').trim()
}

export function parseTags(raw: string): string[] {
  if (!raw.trim()) return []
  return raw
    .split(';')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
}

export function parseMinorUnits(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.round(n)
}

/** Parse yes/no/true/false style flags; blank → null. */
export function parseOptionalBool(raw: string): boolean | null {
  const v = raw.trim().toLowerCase()
  if (!v) return null
  if (['yes', 'y', 'true', '1'].includes(v)) return true
  if (['no', 'n', 'false', '0'].includes(v)) return false
  return null
}

/**
 * Stay catalogue rows often use weekend_break in the CSV.
 * Canonical Discover category for accommodation is places_to_stay.
 */
export function resolveCatalogueCategory(
  categoryRaw: string,
  experienceType: ExperienceType
): string {
  if (experienceType === 'stay') return 'places_to_stay'
  return categoryRaw
}

export function isStayCatalogueRow(experienceType: ExperienceType, category: string): boolean {
  return experienceType === 'stay' || category === 'places_to_stay'
}

export function parseOptionalInt(raw: string, min: number, max: number): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  if (!Number.isFinite(n)) return null
  const rounded = Math.round(n)
  if (rounded < min || rounded > max) return null
  return rounded
}

export function parseIsoDate(raw: string): string | null {
  const trimmed = raw.trim()
  if (!DATE_RE.test(trimmed)) return null
  const d = new Date(`${trimmed}T12:00:00Z`)
  if (Number.isNaN(d.getTime())) return null
  return trimmed
}

/**
 * Map human CSV price_status labels to canonical enum.
 * Blank tickets + Unknown → unknown (never free).
 * Free general admission → free with 0 pence.
 * Published * rate → estimated (starting prices).
 */
export function mapPriceStatus(raw: string): ExperiencePriceStatus {
  const lower = raw.trim().toLowerCase()
  if (!lower || lower === 'unknown') return 'unknown'
  if (lower.includes('free')) return 'free'
  if (lower.startsWith('published')) return 'estimated'
  if (lower === 'exact' || lower === 'estimated' || lower === 'free') return lower
  return 'unknown'
}

export function hasSourcedDates(dateStatus: string): boolean {
  return SOURCED_DATE_STATUSES.has(dateStatus.trim().toLowerCase())
}

export function splitOtherCosts(raw: string): string[] {
  if (!raw.trim()) return []
  return raw
    .split(/[;|]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function buildWhereLabel(city: string | null, region: string | null): string | null {
  const parts = [city, region].filter(Boolean) as string[]
  return parts.length ? parts.join(', ') : null
}

export type MapCatalogueRowResult =
  | { ok: true; mapped: MappedCatalogueExperience }
  | { ok: false; error: string; slug?: string }

export function mapCatalogueRow(row: CatalogueCsvRow): MapCatalogueRowResult {
  const name = cell(row, 'name')
  if (!name) return { ok: false, error: 'Missing name' }

  let slug = cell(row, 'slug') || slugify(name)
  slug = slugify(slug)
  if (!slug) return { ok: false, error: 'Invalid slug', slug: cell(row, 'slug') }

  const typeRaw = cell(row, 'experience_type') || 'place'
  if (!VALID_TYPES.has(typeRaw as ExperienceType)) {
    return { ok: false, error: `Invalid experience_type: ${typeRaw}`, slug }
  }
  const experience_type = typeRaw as ExperienceType

  const categoryRaw = cell(row, 'category')
  const categoryResolved = resolveCatalogueCategory(categoryRaw, experience_type)
  if (!isExperienceCategory(categoryResolved)) {
    return { ok: false, error: `Invalid category: ${categoryRaw || '(blank)'}`, slug }
  }
  const isStay = isStayCatalogueRow(experience_type, categoryResolved)

  const scheduleRaw = cell(row, 'schedule_type') || 'permanent'
  if (!VALID_SCHEDULES.has(scheduleRaw as ExperienceScheduleType)) {
    return { ok: false, error: `Invalid schedule_type: ${scheduleRaw}`, slug }
  }

  const currencyRaw = cell(row, 'currency').toUpperCase() || 'GBP'
  const currency = currencyRaw.length === 3 ? currencyRaw : 'GBP'

  const priceStatusRaw = cell(row, 'price_status')
  let price_status = mapPriceStatus(priceStatusRaw)
  let adult_ticket_pence = parseMinorUnits(cell(row, 'adult_ticket_minor'))
  let child_ticket_pence = parseMinorUnits(cell(row, 'child_ticket_minor'))
  let stay_per_night_pence = parseMinorUnits(cell(row, 'stay_per_night_minor'))

  // Accommodation rates are never admission tickets.
  if (isStay) {
    adult_ticket_pence = null
    child_ticket_pence = null
    if (stay_per_night_pence == null) {
      price_status = 'unknown'
    } else if (price_status === 'unknown') {
      price_status = 'estimated'
    }
  } else if (price_status === 'free') {
    // Blank prices are unknown, never free — unless explicitly free admission
    adult_ticket_pence = adult_ticket_pence ?? 0
    child_ticket_pence = child_ticket_pence ?? 0
  } else if (adult_ticket_pence == null && child_ticket_pence == null) {
    price_status = 'unknown'
  } else if (price_status === 'unknown' && (adult_ticket_pence != null || child_ticket_pence != null)) {
    // CSV said Unknown but supplied numbers — treat as estimated starting prices
    price_status = 'estimated'
  }

  const bookingOrPrice = cell(row, 'booking_or_price_source') || null
  const officialRaw = cell(row, 'official_url_candidate') || null
  const official_url = officialRaw
  const normalized_official_url = normalizeOfficialUrl(officialRaw)

  const dateStatus = cell(row, 'date_status')
  const startParsed = parseIsoDate(cell(row, 'start_date'))
  const endParsed = parseIsoDate(cell(row, 'end_date'))
  const sourced = hasSourcedDates(dateStatus) && !!startParsed

  let start_date: string | null = null
  let end_date: string | null = null
  let occurrence: MappedCatalogueOccurrence | null = null
  let recurrence_note: string | null = null

  if (sourced && startParsed) {
    start_date = startParsed
    end_date = endParsed && (!startParsed || endParsed >= startParsed) ? endParsed : null
    occurrence = {
      occurrence_key: `${slug}-${startParsed}`,
      start_date: startParsed,
      end_date,
      label: name,
      official_url,
      booking_url: bookingOrPrice,
      status: 'scheduled',
    }
  } else if (scheduleRaw === 'recurring' || scheduleRaw === 'permanent') {
    recurrence_note = dateStatus || null
  } else if (dateStatus) {
    recurrence_note = dateStatus
  }

  const rate_source_url = cell(row, 'rate_source_url') || null
  const rate_checked_on = parseIsoDate(cell(row, 'rate_checked_on'))
  const hasSourcedPrice = isStay
    ? stay_per_night_pence != null &&
      (price_status === 'estimated' || price_status === 'exact')
    : price_status === 'estimated' ||
      price_status === 'exact' ||
      (price_status === 'free' && !!cell(row, 'price_checked_on'))

  const price_source: ExperiencePriceSourceType | null = hasSourcedPrice ? 'editorial' : null
  const price_source_url = isStay
    ? rate_source_url || bookingOrPrice || null
    : bookingOrPrice || null

  const image_search_url = cell(row, 'image_search_url') || null
  const image_alt = cell(row, 'image_alt_text') || null
  const image_url = cell(row, 'image_url') || null
  const photographer = cell(row, 'photographer_name') || null
  const licenseRaw = cell(row, 'license_type')
  const license_url = cell(row, 'license_url') || null
  const mediaStatusNote = cell(row, 'media_status') || null

  let licensed_media: MappedCatalogueExperience['licensed_media'] = null
  if (image_url && VALID_LICENSES.has(licenseRaw as ExperienceMediaLicense)) {
    licensed_media = {
      image_url,
      alt_text: image_alt,
      photographer_name: photographer,
      license_type: licenseRaw as ExperienceMediaLicense,
      license_url,
      source_name: 'catalogue_import',
      source_url: image_search_url,
    }
  }

  const media_candidate: MappedCatalogueMediaCandidate | null =
    image_search_url || image_alt || mediaStatusNote
      ? {
          image_search_url,
          image_alt_text: image_alt,
          image_url: image_url || null,
          photographer_name: photographer,
          license_type: licenseRaw || null,
          license_url,
          media_status: 'candidate',
          notes: mediaStatusNote,
        }
      : null

  const city = cell(row, 'city') || null
  const region = cell(row, 'region') || null
  const country = cell(row, 'country') || 'United Kingdom'
  const country_code = cell(row, 'country_code') || null

  const defaultNightsRaw = parseOptionalInt(cell(row, 'default_nights'), 0, 60)
  const default_nights = isStay
    ? defaultNightsRaw ?? 2
    : defaultNightsRaw ?? 0

  const mapped: MappedCatalogueExperience = {
    slug,
    name: name.slice(0, 200),
    category: categoryResolved,
    experience_type,
    region,
    city,
    country,
    country_code,
    where_label: buildWhereLabel(city, region),
    summary: cell(row, 'summary') || null,
    description: cell(row, 'description') || null,
    tags: parseTags(cell(row, 'tags')),
    suggested_duration: cell(row, 'suggested_duration') || null,
    schedule_type: scheduleRaw as ExperienceScheduleType,
    start_date,
    end_date,
    recurrence_note,
    official_url,
    normalized_official_url,
    booking_url: bookingOrPrice,
    currency,
    adult_ticket_pence,
    child_ticket_pence,
    age_free_under: isStay ? null : parseOptionalInt(cell(row, 'age_free_under'), 0, 18),
    age_adult_from: isStay ? null : parseOptionalInt(cell(row, 'age_adult_from'), 1, 25),
    parking_pence: parseMinorUnits(cell(row, 'parking_minor')),
    default_nights,
    extra_unknown: splitOtherCosts(cell(row, 'other_costs_to_check')),
    price_note: cell(row, 'price_note') || null,
    price_status,
    price_source,
    price_source_url,
    image_search_url,
    image_alt_candidate: image_alt,
    stay_per_night_pence: isStay ? stay_per_night_pence : null,
    accommodation_type: cell(row, 'accommodation_type') || null,
    facilities: parseTags(cell(row, 'facilities')),
    family_friendly: parseOptionalBool(cell(row, 'family_friendly')),
    adults_only: parseOptionalBool(cell(row, 'adults_only')),
    pets_allowed: parseOptionalBool(cell(row, 'pets_allowed')),
    max_occupancy: parseOptionalInt(cell(row, 'max_occupancy'), 1, 100),
    min_nights: parseOptionalInt(cell(row, 'min_nights'), 1, 60),
    seasonal_availability: cell(row, 'seasonal_availability') || cell(row, 'date_status') || null,
    breakfast_included: parseOptionalBool(cell(row, 'breakfast_included')),
    breakfast_note: cell(row, 'breakfast_note') || null,
    additional_fees: splitOtherCosts(cell(row, 'additional_fees')),
    accessibility_note: cell(row, 'accessibility_note') || null,
    rate_basis: cell(row, 'rate_basis') || null,
    rate_source_url,
    rate_checked_on,
    source_verification: cell(row, 'source_verification') || null,
    image_permission_status: cell(row, 'image_permission_status') || null,
    booking_checks: cell(row, 'booking_checks') || null,
    status: 'draft',
    origin_source: 'catalogue_import',
    source_attribution: cell(row, 'date_source_url') || bookingOrPrice || officialRaw,
    occurrence: isStay ? null : occurrence,
    media_candidate,
    licensed_media,
  }

  return { ok: true, mapped }
}

/** Minimal CSV parser supporting quoted fields and newlines inside quotes. */
export function parseCatalogueCsv(text: string): CatalogueCsvRow[] {
  const cleaned = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let current: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]
    const next = cleaned[i + 1]
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
      continue
    }
    if (ch === ',') {
      current.push(field)
      field = ''
      continue
    }
    if (ch === '\n' || (ch === '\r' && next === '\n')) {
      if (ch === '\r') i++
      current.push(field)
      field = ''
      if (current.some((c) => c.trim())) rows.push(current)
      current = []
      continue
    }
    if (ch === '\r') {
      current.push(field)
      field = ''
      if (current.some((c) => c.trim())) rows.push(current)
      current = []
      continue
    }
    field += ch
  }
  current.push(field)
  if (current.some((c) => c.trim())) rows.push(current)

  if (rows.length < 2) return []
  const headers = rows[0].map((h) => h.replace(/^\uFEFF/, '').trim())
  return rows.slice(1).map((cols) => {
    const obj: CatalogueCsvRow = {}
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? ''
    })
    return obj
  })
}

export function normalizeNameForMatch(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function namesLikelyDuplicate(a: string, b: string): boolean {
  const na = normalizeNameForMatch(a)
  const nb = normalizeNameForMatch(b)
  if (!na || !nb) return false
  if (na === nb) return true
  // Containment only when the shorter name is substantial (avoids "Longleat" alone)
  if (na.includes(nb) || nb.includes(na)) {
    const shorter = na.length <= nb.length ? na : nb
    return shorter.length >= 16
  }
  return false
}
