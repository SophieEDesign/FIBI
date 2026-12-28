import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  COOKIE_CONSENT_KEY,
  acceptCookieConsent,
  getCookieConsent,
  hasAnalyticsConsent,
  onCookieConsentChange,
  rejectCookieConsent,
  withdrawCookieConsent,
} from '@/lib/cookie-consent'
import { stubBrowser } from '../mocks/browser'

describe('cookie consent', () => {
  let browser: ReturnType<typeof stubBrowser>

  beforeEach(() => {
    browser = stubBrowser()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('has no choice by default', () => {
    expect(getCookieConsent()).toBeNull()
    expect(hasAnalyticsConsent()).toBe(false)
    browser.storage.set(COOKIE_CONSENT_KEY, 'something-else')
    expect(getCookieConsent()).toBeNull()
  })

  it('keeps an existing accepted choice', () => {
    browser.storage.set('cookie_consent', 'accepted')
    expect(hasAnalyticsConsent()).toBe(true)
  })

  it('stores acceptance and tells listeners', () => {
    const listener = vi.fn()
    const unsubscribe = onCookieConsentChange(listener)
    acceptCookieConsent()
    expect(getCookieConsent()).toBe('accepted')
    expect(listener).toHaveBeenCalledWith('accepted')
    unsubscribe()
    rejectCookieConsent()
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('stores rejection', () => {
    const listener = vi.fn()
    onCookieConsentChange(listener)
    rejectCookieConsent()
    expect(getCookieConsent()).toBe('rejected')
    expect(hasAnalyticsConsent()).toBe(false)
    expect(listener).toHaveBeenCalledWith('rejected')
  })

  it('withdraws consent and clears only analytics cookies', () => {
    acceptCookieConsent()
    browser.cookies.set('_ga', 'GA1.1.1')
    browser.cookies.set('_ga_ABC123', 'GS1')
    browser.cookies.set('sb-session', 'keep')
    const listener = vi.fn()
    onCookieConsentChange(listener)

    withdrawCookieConsent()

    expect(getCookieConsent()).toBeNull()
    expect(listener).toHaveBeenCalledWith(null)
    expect([...browser.cookies.keys()]).toEqual(['sb-session'])
    expect(browser.cookieWrites.some((c) => c.startsWith('_ga=') && c.includes('domain=.fibi.world'))).toBe(true)
  })
})
