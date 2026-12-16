/**
 * Content readiness for catalogue experiences.
 * Mandatory blockers prevent publish; warnings do not.
 * Unknown price is allowed when price_verified_at is set.
 */

export type ReadinessCheckStatus = 'ok' | 'unreachable' | 'blocked' | 'invalid'

export interface ReadinessInput {
  name?: string | null
  category?: string | null
  city?: string | null
  region?: string | null
  country?: string | null
  latitude?: number | null
  longitude?: number | null
  google_place_id?: string | null
  official_url?: string | null
  normalized_official_url?: string | null
  official_url_checked_at?: string | null
  official_url_check_status?: string | null
  official_url_override?: boolean | null
  source_verification?: string | null
  schedule_type?: string | null
  experience_type?: string | null
  start_date?: string | null
  end_date?: string | null
  dates_verified_at?: string | null
  booking_url?: string | null
  price_status?: string | null
  price_verified_at?: string | null
  adult_ticket_pence?: number | null
  stay_per_night_pence?: number | null
  /** True when at least one licensed experience_media row exists. */
  hasLicensedMedia?: boolean
  /** True when at least one scheduled occurrence exists (for event types). */
  hasOccurrence?: boolean
}

export interface ContentReadiness {
  ready: boolean
  blockers: string[]
  warnings: string[]
  /** 0–100; mandatory weight more than warnings. */
  score: number
}

const DATED_TYPES = new Set(['event', 'series'])
const DATED_SCHEDULES = new Set(['fixed', 'recurring'])

function hasText(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0
}

function hasCoords(input: ReadinessInput): boolean {
  return (
    typeof input.latitude === 'number' &&
    Number.isFinite(input.latitude) &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.longitude)
  )
}

function needsDateVerification(input: ReadinessInput): boolean {
  if (input.experience_type && DATED_TYPES.has(input.experience_type)) return true
  if (input.schedule_type && DATED_SCHEDULES.has(input.schedule_type)) return true
  return false
}

function urlCheckOk(input: ReadinessInput): boolean {
  if (input.official_url_override) return true
  if (!hasText(input.official_url) && !hasText(input.normalized_official_url)) {
    return false
  }
  return input.official_url_check_status === 'ok' && hasText(input.official_url_checked_at)
}

/**
 * Evaluate whether an experience may be published.
 */
export function assessContentReadiness(input: ReadinessInput): ContentReadiness {
  const blockers: string[] = []
  const warnings: string[] = []

  if (!hasText(input.name)) blockers.push('Add a clear title.')
  if (!hasText(input.category)) blockers.push('Choose a category.')

  const hasPlace = hasText(input.city) || hasText(input.region)
  if (!hasPlace || !hasText(input.country)) {
    blockers.push('Add a location (city or region, plus country).')
  }

  if (!hasCoords(input) && !hasText(input.google_place_id)) {
    blockers.push('Add map coordinates or a Google Place.')
  }

  if (!urlCheckOk(input)) {
    if (!hasText(input.official_url) && !hasText(input.normalized_official_url)) {
      blockers.push('Add an official URL, or mark it reviewed with an override.')
    } else if (input.official_url_check_status === 'unreachable') {
      blockers.push('Official URL is unreachable. Re-check it, or confirm an override.')
    } else if (input.official_url_check_status === 'invalid' || input.official_url_check_status === 'blocked') {
      blockers.push('Official URL failed validation. Fix the link, or confirm an override.')
    } else {
      blockers.push('Validate the official URL before publishing.')
    }
  }

  if (!hasText(input.source_verification)) {
    blockers.push('Record how the facts were verified (source verification).')
  }

  if (needsDateVerification(input)) {
    const hasDates =
      hasText(input.start_date) || hasText(input.end_date) || Boolean(input.hasOccurrence)
    if (!hasDates) {
      blockers.push('Add dates or at least one occurrence for this dated experience.')
    } else if (!hasText(input.dates_verified_at)) {
      blockers.push('Verify the dates before publishing.')
    }
  }

  // Warnings (do not block)
  if (!input.hasLicensedMedia) {
    warnings.push('Add a licensed image before featuring this widely.')
  }
  if (!hasText(input.booking_url)) {
    warnings.push('A booking link helps people take the next step.')
  }

  const priceKnown =
    input.price_status === 'free' ||
    (input.price_status === 'exact' &&
      (input.adult_ticket_pence != null || input.stay_per_night_pence != null)) ||
    (input.price_status === 'estimated' &&
      (input.adult_ticket_pence != null || input.stay_per_night_pence != null))

  if (!priceKnown) {
    if (!hasText(input.price_verified_at)) {
      warnings.push('Price is unknown — mark it checked so visitors know it was reviewed.')
    }
  } else if (!hasText(input.price_verified_at)) {
    warnings.push('Confirm the price was checked recently.')
  }

  const mandatorySlots = 6 + (needsDateVerification(input) ? 1 : 0)
  const mandatoryOk = mandatorySlots - blockers.length
  const warnSlots = 3
  const warnOk = warnSlots - Math.min(warnings.length, warnSlots)
  const score = Math.max(
    0,
    Math.min(
      100,
      Math.round((mandatoryOk / mandatorySlots) * 75 + (warnOk / warnSlots) * 25)
    )
  )

  return {
    ready: blockers.length === 0,
    blockers,
    warnings,
    score,
  }
}

export function readinessLabel(readiness: ContentReadiness): string {
  if (readiness.ready && readiness.warnings.length === 0) return 'Ready'
  if (readiness.ready) return 'Ready with notes'
  return 'Needs work'
}
