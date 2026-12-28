import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

const signInWithIdToken = vi.fn()
const profileUpdate = vi.fn()

vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _key: string, opts: any) => ({
    auth: {
      signInWithIdToken: async (creds: unknown) => {
        const result = await signInWithIdToken(creds)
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

import { POST } from '@/app/auth/callback/route'
import { createNonce, GOOGLE_NEXT_COOKIE, GOOGLE_NONCE_COOKIE } from '@/lib/google-sign-in'

const CLIENT_ID = 'test-client.apps.googleusercontent.com'

function idToken(claims: Record<string, unknown>) {
  const enc = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url')
  return `${enc({ alg: 'RS256' })}.${enc({ aud: CLIENT_ID, ...claims })}.sig`
}

function post(fields: Record<string, string>, cookies: Record<string, string> = {}) {
  return POST(
    new NextRequest('https://www.fibi.world/auth/callback', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        cookie: Object.entries(cookies).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; '),
      },
      body: new URLSearchParams(fields).toString(),
    })
  )
}

describe('POST /auth/callback', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', CLIENT_ID)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    signInWithIdToken.mockResolvedValue({
      error: null,
      data: { session: { user: { id: 'u1', email_confirmed_at: 'now', app_metadata: { provider: 'google' } } } },
    })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('signs in with a matching nonce and lands on the app', async () => {
    const { nonce, hashedNonce } = await createNonce()
    const token = idToken({ nonce: hashedNonce })
    const res = await post({ credential: token, g_csrf_token: 'c' }, { [GOOGLE_NONCE_COOKIE]: nonce, g_csrf_token: 'c' })

    expect(signInWithIdToken).toHaveBeenCalledWith({ provider: 'google', token, nonce })
    expect(profileUpdate).toHaveBeenCalled()
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('https://www.fibi.world/app?confirmed=true')
    expect(res.cookies.get('sb-session')?.value).toBe('ok')
    expect(res.cookies.get(GOOGLE_NONCE_COOKIE)?.value).toBe('')
  })

  it('returns to the requested page', async () => {
    const { nonce, hashedNonce } = await createNonce()
    const token = idToken({ nonce: hashedNonce })
    const fromState = await post({ credential: token, state: '/board/cornwall?save=1' }, { [GOOGLE_NONCE_COOKIE]: nonce })
    expect(fromState.headers.get('location')).toBe('https://www.fibi.world/board/cornwall?save=1')

    const fromCookie = await post(
      { id_token: token },
      { [GOOGLE_NONCE_COOKIE]: nonce, [GOOGLE_NEXT_COOKIE]: '/add?url=x' }
    )
    expect(fromCookie.headers.get('location')).toBe('https://www.fibi.world/add?url=x')
  })

  it('ignores off-site redirect targets', async () => {
    const { nonce, hashedNonce } = await createNonce()
    const res = await post(
      { credential: idToken({ nonce: hashedNonce }), state: '//evil.example' },
      { [GOOGLE_NONCE_COOKIE]: nonce }
    )
    expect(res.headers.get('location')).toBe('https://www.fibi.world/app?confirmed=true')
  })

  it('rejects credentials this browser did not request', async () => {
    const { nonce, hashedNonce } = await createNonce()
    const other = await createNonce()
    const cases: [Record<string, string>, Record<string, string>][] = [
      [{ credential: idToken({ nonce: hashedNonce }) }, {}],
      [{ credential: idToken({ nonce: other.hashedNonce }) }, { [GOOGLE_NONCE_COOKIE]: nonce }],
      [{ credential: idToken({ nonce: hashedNonce, aud: 'someone-else' }) }, { [GOOGLE_NONCE_COOKIE]: nonce }],
      [{ credential: idToken({ nonce: hashedNonce }), g_csrf_token: 'a' }, { [GOOGLE_NONCE_COOKIE]: nonce, g_csrf_token: 'b' }],
      [{ credential: 'not-a-token' }, { [GOOGLE_NONCE_COOKIE]: nonce }],
    ]
    for (const [fields, cookies] of cases) {
      const res = await post(fields, cookies)
      expect(res.status).toBe(303)
      expect(res.headers.get('location')).toBe('https://www.fibi.world/login?error=auth_failed')
    }
    expect(signInWithIdToken).not.toHaveBeenCalled()
  })

  it('keeps the return page when Supabase refuses the sign-in', async () => {
    signInWithIdToken.mockResolvedValue({ error: { message: 'Nope' }, data: { session: null } })
    const { nonce, hashedNonce } = await createNonce()
    const res = await post({ credential: idToken({ nonce: hashedNonce }), state: '/saved' }, { [GOOGLE_NONCE_COOKIE]: nonce })
    const location = new URL(res.headers.get('location')!)
    expect(location.pathname).toBe('/login')
    expect(location.searchParams.get('redirect')).toBe('/saved')
    expect(location.searchParams.get('error')).toBe('auth_failed')
  })
})
