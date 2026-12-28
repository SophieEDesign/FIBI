/** Analytics consent stored in localStorage, shared by the banner, GA and attribution. */

export const COOKIE_CONSENT_KEY = 'cookie_consent'
export const COOKIE_CONSENT_EVENT = 'fibi:cookie-consent'

export type CookieConsent = 'accepted' | 'rejected'

export function getCookieConsent(): CookieConsent | null {
  if (typeof window === 'undefined') return null
  try {
    const value = window.localStorage.getItem(COOKIE_CONSENT_KEY)
    return value === 'accepted' || value === 'rejected' ? value : null
  } catch {
    return null
  }
}

export function hasAnalyticsConsent(): boolean {
  return getCookieConsent() === 'accepted'
}

function notify(value: CookieConsent | null): void {
  window.dispatchEvent(new CustomEvent<CookieConsent | null>(COOKIE_CONSENT_EVENT, { detail: value }))
}

function store(value: CookieConsent): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, value)
  } catch {
    // Storage can be blocked. Listeners still hear the choice for this page.
  }
  if (value === 'rejected') clearAnalyticsCookies()
  notify(value)
}

export function acceptCookieConsent(): void {
  store('accepted')
}

export function rejectCookieConsent(): void {
  store('rejected')
}

/** Forget the stored choice so the banner asks again. */
export function withdrawCookieConsent(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(COOKIE_CONSENT_KEY)
  } catch {
    // Storage can be blocked.
  }
  clearAnalyticsCookies()
  notify(null)
}

export function onCookieConsentChange(listener: (value: CookieConsent | null) => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const onChange = (event: Event) => listener((event as CustomEvent<CookieConsent | null>).detail ?? null)
  const onStorage = (event: StorageEvent) => {
    if (event.key === COOKIE_CONSENT_KEY || event.key === null) listener(getCookieConsent())
  }
  window.addEventListener(COOKIE_CONSENT_EVENT, onChange)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(COOKIE_CONSENT_EVENT, onChange)
    window.removeEventListener('storage', onStorage)
  }
}

/** Remove Google Analytics cookies set on this host or any parent domain. */
export function clearAnalyticsCookies(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  const names = document.cookie
    .split(';')
    .map((part) => part.split('=')[0]?.trim() ?? '')
    .filter((name) => name === '_ga' || name.startsWith('_ga_') || name === '_gid')
  if (names.length === 0) return

  const labels = (window.location?.hostname ?? '').split('.')
  const domains: string[] = []
  for (let i = 0; i < labels.length - 1; i++) {
    domains.push(labels.slice(i).join('.'))
  }

  for (const name of names) {
    const expired = `${name}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT`
    document.cookie = expired
    for (const domain of domains) {
      document.cookie = `${expired}; domain=.${domain}`
    }
  }
}
