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

  const categoryRaw = cell(row, 'category')
  if (!isExperienceCategory(categoryRaw)) {
    return { ok: false, error: `Invalid category: ${categoryRaw || '(blank)'}`, slug }
  }

  const typeRaw = cell(row, 'experience_type') || 'place'
  if (!VALID_TYPES.has(typeRaw as ExperienceType)) {
    return { ok: false, error: `Invalid experience_type: ${typeRaw}`, slug }
  }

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

  // Blank prices are unknown, never free — unless explicitly free admission
  if (price_status === 'free') {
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

  const hasSourcedPrice =
    price_status === 'estimated' ||
    price_status === 'exact' ||
    (price_status === 'free' && cell(row, 'price_checked_on'))

  const price_source: ExperiencePriceSourceType | null = hasSourcedPrice ? 'editorial' : null
  const price_source_url = bookingOrPrice || null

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

  const defaultNights = parseOptionalInt(cell(row, 'default_nights'), 0, 60) ?? 0

  const mapped: MappedCatalogueExperience = {
    slug,
    name: name.slice(0, 200),
    category: categoryRaw,
    experience_type: typeRaw as ExperienceType,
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
    age_free_under: parseOptionalInt(cell(row, 'age_free_under'), 0, 18),
    age_adult_from: parseOptionalInt(cell(row, 'age_adult_from'), 1, 25),
    parking_pence: parseMinorUnits(cell(row, 'parking_minor')),
    default_nights: defaultNights,
    extra_unknown: splitOtherCosts(cell(row, 'other_costs_to_check')),
    price_note: cell(row, 'price_note') || null,
    price_status,
    price_source,
    price_source_url,
    image_search_url,
    image_alt_candidate: image_alt,
    status: 'draft',
    origin_source: 'catalogue_import',
    source_attribution: cell(row, 'date_source_url') || bookingOrPrice || officialRaw,
    occurrence,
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
