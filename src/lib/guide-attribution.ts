/** Guide signup attribution — cookie + helpers for traffic measurement. Needs analytics consent. */
import { getCookieConsent, type CookieConsent } from '@/lib/cookie-consent'

export const GUIDE_ATTR_COOKIE = 'fibi_guide_attr'
const GUIDE_ATTR_MAX_AGE_DAYS = 30

/** Held in memory until the visitor makes a consent choice. */
let pendingGuideId: string | null = null

function storeGuideAttribution(guideId: string): void {
  const maxAge = GUIDE_ATTR_MAX_AGE_DAYS * 24 * 60 * 60
  document.cookie = `${GUIDE_ATTR_COOKIE}=${encodeURIComponent(guideId)}; path=/; max-age=${maxAge}; SameSite=Lax`
}

export function setGuideAttribution(guideId: string): void {
  if (typeof document === 'undefined' || !guideId) return
  const consent = getCookieConsent()
  if (consent === 'accepted') storeGuideAttribution(guideId)
  else if (consent === null) pendingGuideId = guideId
}

export function syncGuideAttributionWithConsent(consent: CookieConsent | null): void {
  if (consent === 'accepted') {
    if (pendingGuideId) storeGuideAttribution(pendingGuideId)
    pendingGuideId = null
    return
  }
  clearGuideAttribution()
}

export function getGuideAttributionFromCookie(): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${GUIDE_ATTR_COOKIE}=([^;]*)`))
  if (!match?.[1]) return null
  try {
    return decodeURIComponent(match[1])
  } catch {
    return null
  }
}

export function clearGuideAttribution(): void {
  pendingGuideId = null
  clearStoredGuideAttribution()
}

export function clearStoredGuideAttribution(): void {
  if (typeof document === 'undefined') return
  if (document.cookie.includes(`${GUIDE_ATTR_COOKIE}=`)) {
    document.cookie = `${GUIDE_ATTR_COOKIE}=; path=/; max-age=0; SameSite=Lax`
  }
}

export function signupGuideAttribution(fromGuide: string | null): string | undefined {
  if (getCookieConsent() !== 'accepted') return undefined
  return fromGuide || getGuideAttributionFromCookie() || undefined
}

export function signupHrefForGuide(slug: string, redirectPath: string): string {
  const params = new URLSearchParams({
    redirect: redirectPath,
    from_guide: slug,
  })
  return `/signup?${params.toString()}`
}
