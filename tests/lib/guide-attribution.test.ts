import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { acceptCookieConsent, rejectCookieConsent, withdrawCookieConsent } from '@/lib/cookie-consent'
import {
  GUIDE_ATTR_COOKIE,
  clearGuideAttribution,
  clearStoredGuideAttribution,
  getGuideAttributionFromCookie,
  setGuideAttribution,
  signupGuideAttribution,
  syncGuideAttributionWithConsent,
} from '@/lib/guide-attribution'
import { stubBrowser } from '../mocks/browser'

describe('guide attribution consent', () => {
  let browser: ReturnType<typeof stubBrowser>

  beforeEach(() => {
    browser = stubBrowser()
    clearGuideAttribution()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('waits for consent before storing', () => {
    setGuideAttribution('guide-1')
    clearStoredGuideAttribution()
    expect(browser.cookies.has(GUIDE_ATTR_COOKIE)).toBe(false)
    expect(signupGuideAttribution('cornwall')).toBeUndefined()

    acceptCookieConsent()
    syncGuideAttributionWithConsent('accepted')
    expect(getGuideAttributionFromCookie()).toBe('guide-1')
    expect(signupGuideAttribution(null)).toBe('guide-1')
    expect(signupGuideAttribution('cornwall')).toBe('cornwall')
  })

  it('stores nothing after rejection and clears on withdrawal', () => {
    rejectCookieConsent()
    setGuideAttribution('guide-1')
    expect(browser.cookies.has(GUIDE_ATTR_COOKIE)).toBe(false)

    acceptCookieConsent()
    setGuideAttribution('guide-1')
    expect(browser.cookies.has(GUIDE_ATTR_COOKIE)).toBe(true)
    withdrawCookieConsent()
    syncGuideAttributionWithConsent(null)
    expect(browser.cookies.has(GUIDE_ATTR_COOKIE)).toBe(false)
  })
})
