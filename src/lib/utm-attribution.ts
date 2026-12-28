/** First-touch channel attribution. Stored in a first-party cookie only with analytics consent. */
import { getCookieConsent, type CookieConsent } from '@/lib/cookie-consent'

export const UTM_ATTR_COOKIE = 'fibi_utm_attr'
/** Short-lived marker set after a new Google sign-in that could not read attribution cookies. */
export const PENDING_ATTRIBUTION_COOKIE = 'fibi_attr_pending'
const UTM_ATTR_MAX_AGE_DAYS = 30
const MAX_LENGTH = 100

export type UtmAttribution = {
  source: string | null
  medium: string | null
  campaign: string | null
}

/** Held in memory until the visitor makes a consent choice. */
let pending: UtmAttribution | null = null

export function sanitiseUtmValue(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const cleaned = value
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N} _.\-+:/|]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LENGTH)
    .trim()
  return cleaned || null
}

function build(source: unknown, medium: unknown, campaign: unknown): UtmAttribution | null {
  const utm = {
    source: sanitiseUtmValue(source),
    medium: sanitiseUtmValue(medium),
    campaign: sanitiseUtmValue(campaign),
  }
  return utm.source || utm.medium || utm.campaign ? utm : null
}

export function parseUtmParams(params: URLSearchParams): UtmAttribution | null {
  return build(params.get('utm_source'), params.get('utm_medium'), params.get('utm_campaign'))
}

export function parseUtmCookie(raw: string | null | undefined): UtmAttribution | null {
  if (!raw || raw.length > 2000) return null
  try {
    const text = raw.startsWith('{') ? raw : decodeURIComponent(raw)
    const data = JSON.parse(text) as Record<string, unknown> | null
    if (!data || typeof data !== 'object') return null
    return build(data.source, data.medium, data.campaign)
  } catch {
    return null
  }
}

export function getUtmAttributionFromCookie(): UtmAttribution | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${UTM_ATTR_COOKIE}=([^;]*)`))
  return parseUtmCookie(match?.[1])
}

export function clearUtmAttribution(): void {
  pending = null
  if (typeof document === 'undefined') return
  if (document.cookie.includes(`${UTM_ATTR_COOKIE}=`)) {
    document.cookie = `${UTM_ATTR_COOKIE}=; path=/; max-age=0; SameSite=Lax`
  }
}

function store(utm: UtmAttribution): void {
  if (getUtmAttributionFromCookie()) return
  const maxAge = UTM_ATTR_MAX_AGE_DAYS * 24 * 60 * 60
  document.cookie = `${UTM_ATTR_COOKIE}=${encodeURIComponent(JSON.stringify(utm))}; path=/; max-age=${maxAge}; SameSite=Lax`
}

/** Remember the first UTM values seen. Only stored once analytics consent is given. */
export function captureUtmAttribution(params: URLSearchParams, consent: CookieConsent | null = getCookieConsent()): void {
  if (typeof document === 'undefined' || consent === 'rejected') return
  const utm = parseUtmParams(params)
  if (!utm) return
  if (consent === 'accepted') store(utm)
  else if (!pending) pending = utm
}

export function syncUtmAttributionWithConsent(consent: CookieConsent | null): void {
  if (consent === 'accepted') {
    if (pending) store(pending)
    pending = null
    return
  }
  clearUtmAttribution()
}
