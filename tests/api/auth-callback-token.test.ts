import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const verifyOtp = vi.fn()
const profileUpdate = vi.fn()

vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _key: string, opts: any) => ({
    auth: {
      verifyOtp: async (creds: unknown) => {
        const result = await verifyOtp(creds)
        if (result.data?.session) opts.cookies.setAll([{ name: 'sb-session', value: 'ok', options: {} }])
        return result
      },
    },
    from: () => ({
      update: (values: unknown) => {
        profileUpdate(values)
        return { eq: () => ({ is: async () => ({ error: null }) }) }
      },
    }),
  }),
}))

vi.mock('@/lib/getting-started-email', () => ({
  sendGettingStartedAfterCallback: async () => {},
  shouldOfferMarketingPrompt: async () => false,
}))

vi.mock('@/lib/apply-signup-utm-attribution', () => ({
  applyCallbackAttribution: async () => {},
  isFirstCallbackSignIn: async () => false,
}))

import { GET } from '@/app/auth/callback/route'

describe('GET /auth/callback token_hash', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    verifyOtp.mockResolvedValue({
      error: null,
      data: { session: { user: { id: 'u1', email: 'a@example.com', email_confirmed_at: 'now' } } },
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('signs in from a branded magic-link token', async () => {
    const res = await GET(
      new NextRequest('https://www.fibi.world/auth/callback?token_hash=tok_1&type=magiclink&next=/app')
    )
    expect(verifyOtp).toHaveBeenCalledWith({ type: 'magiclink', token_hash: 'tok_1' })
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://www.fibi.world/app')
    expect(res.cookies.get('sb-session')?.value).toBe('ok')
  })

  it('sends a recovery token to the reset page', async () => {
    const res = await GET(
      new NextRequest('https://www.fibi.world/auth/callback?token_hash=tok_r&type=recovery')
    )
    expect(verifyOtp).toHaveBeenCalledWith({ type: 'recovery', token_hash: 'tok_r' })
    expect(res.headers.get('location')).toBe('https://www.fibi.world/reset-password')
  })
})
