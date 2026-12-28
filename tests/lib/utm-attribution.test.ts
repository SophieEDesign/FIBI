import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { acceptCookieConsent, rejectCookieConsent } from '@/lib/cookie-consent'
import {
  UTM_ATTR_COOKIE,
  captureUtmAttribution,
  clearUtmAttribution,
  getUtmAttributionFromCookie,
  parseUtmCookie,
  parseUtmParams,
  sanitiseUtmValue,
  syncUtmAttributionWithConsent,
} from '@/lib/utm-attribution'
import { applySignupUtmAttribution, isNewCallbackAccount } from '@/lib/apply-signup-utm-attribution'
import { stubBrowser } from '../mocks/browser'

const shared = new URLSearchParams('utm_source=shared_board&utm_medium=attribution')

describe('UTM capture', () => {
  let browser: ReturnType<typeof stubBrowser>

  beforeEach(() => {
    browser = stubBrowser()
    clearUtmAttribution()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sanitises and shortens values', () => {
    expect(sanitiseUtmValue('  <b>spring</b> sale ')).toBe('bspring/b sale')
    expect(sanitiseUtmValue('x'.repeat(300))).toHaveLength(100)
    expect(sanitiseUtmValue('   ')).toBeNull()
    expect(parseUtmParams(new URLSearchParams('q=1'))).toBeNull()
    expect(parseUtmCookie('not json')).toBeNull()
  })

  it('waits for consent before storing', () => {
    captureUtmAttribution(shared)
    expect(browser.cookies.has(UTM_ATTR_COOKIE)).toBe(false)

    acceptCookieConsent()
    syncUtmAttributionWithConsent('accepted')
    expect(getUtmAttributionFromCookie()).toEqual({ source: 'shared_board', medium: 'attribution', campaign: null })
    expect(browser.cookieWrites.at(-1)).toContain(`max-age=${30 * 24 * 60 * 60}`)
  })

  it('keeps the first touch', () => {
    acceptCookieConsent()
    captureUtmAttribution(shared)
    captureUtmAttribution(new URLSearchParams('utm_source=newsletter'))
    expect(getUtmAttributionFromCookie()?.source).toBe('shared_board')
  })

  it('stores nothing after rejection and clears on withdrawal', () => {
    captureUtmAttribution(shared)
    rejectCookieConsent()
    syncUtmAttributionWithConsent('rejected')
    captureUtmAttribution(shared)
    expect(browser.cookies.has(UTM_ATTR_COOKIE)).toBe(false)

    acceptCookieConsent()
    syncUtmAttributionWithConsent('accepted')
    expect(browser.cookies.has(UTM_ATTR_COOKIE)).toBe(false)

    captureUtmAttribution(shared)
    expect(browser.cookies.has(UTM_ATTR_COOKIE)).toBe(true)
    syncUtmAttributionWithConsent(null)
    expect(browser.cookies.has(UTM_ATTR_COOKIE)).toBe(false)
  })
})

function fakeAdmin(profile: Record<string, unknown>, fail = false) {
  return {
    from: () => ({
      update: (patch: Record<string, unknown>) => {
        const query = {
          eq: () => query,
          is: (column: string, value: null) => ({
            select: async () => {
              if (fail) return { data: null, error: { message: 'column does not exist' } }
              if ((profile[column] ?? null) !== value) return { data: [], error: null }
              Object.assign(profile, patch)
              return { data: [{ id: 'u1' }], error: null }
            },
          }),
        }
        return query
      },
    }),
  } as unknown as SupabaseClient
}

describe('applySignupUtmAttribution', () => {
  it('writes once per profile', async () => {
    const profile: Record<string, unknown> = {}
    const admin = fakeAdmin(profile)
    const first = encodeURIComponent(JSON.stringify({ source: 'instagram', medium: 'social', campaign: 'launch' }))
    expect(await applySignupUtmAttribution(admin, 'u1', first)).toBe(true)
    expect(await applySignupUtmAttribution(admin, 'u1', JSON.stringify({ source: 'other' }))).toBe(false)
    expect(profile).toMatchObject({
      signup_utm_source: 'instagram',
      signup_utm_medium: 'social',
      signup_utm_campaign: 'launch',
    })
    expect(profile.signup_utm_at).toBeTruthy()
  })

  it('does not throw when the columns are missing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await applySignupUtmAttribution(fakeAdmin({}, true), 'u1', '{"source":"x"}')).toBe(false)
    warn.mockRestore()
  })

  it('only treats recent accounts as new', () => {
    const now = Date.parse('2026-12-28T12:00:00Z')
    expect(isNewCallbackAccount('2026-12-28T11:00:00Z', now)).toBe(true)
    expect(isNewCallbackAccount('2026-12-20T11:00:00Z', now)).toBe(false)
    expect(isNewCallbackAccount(undefined, now)).toBe(false)
  })
})
