import { createServerClient } from '@supabase/ssr'
import type { EmailOtpType, User } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import {
  applyCookiesToResponse,
  requestCookieMethods,
  type CookieToSet,
} from '@/lib/supabase/cookies'
import { REDIRECT_COOKIE, safeRedirectPath } from '@/lib/auth-redirect'
import { applyCallbackAttribution, isFirstCallbackSignIn } from '@/lib/apply-signup-utm-attribution'
import { PENDING_ATTRIBUTION_COOKIE } from '@/lib/utm-attribution'
import { sendGettingStartedAfterCallback, shouldOfferMarketingPrompt } from '@/lib/getting-started-email'
import { MARKETING_PROMPT_COOKIE } from '@/lib/marketing-prompt'
import {
  GOOGLE_COOKIE_PATH,
  GOOGLE_NEXT_COOKIE,
  GOOGLE_NONCE_COOKIE,
  isExpectedGoogleCredential,
} from '@/lib/google-sign-in'

const EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
])

function parseEmailOtpType(value: string | null): EmailOtpType | null {
  if (!value) return null
  return EMAIL_OTP_TYPES.has(value as EmailOtpType) ? (value as EmailOtpType) : null
}

/**
 * Prefer the request URL origin (www.fibi.world vs fibi.world).
 * Avoid Origin header — often missing on OAuth GET redirects.
 */
function getRedirectOrigin(request: NextRequest): string {
  const origin = request.nextUrl.origin

  if (origin.includes('localhost')) {
    if (process.env.NEXT_PUBLIC_SITE_URL) {
      return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '')
    }
    if (process.env.VERCEL_URL) {
      return `https://${process.env.VERCEL_URL}`.replace(/\/+$/, '')
    }
  }

  return origin.replace(/\/+$/, '')
}

function createCallbackClient(request: NextRequest, supabaseUrl: string, supabaseKey: string) {
  // Collect session cookies so we can attach them to the redirect response.
  // Returning NextResponse.redirect() after cookies().set() can drop the session.
  const pendingCookies: CookieToSet[] = []
  let pendingHeaders: Record<string, string> = {}

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: requestCookieMethods(request, (cookiesToSet, headers) => {
      pendingCookies.push(...cookiesToSet)
      pendingHeaders = headers
    }),
  })

  const withSession = (res: NextResponse) => {
    applyCookiesToResponse(res, pendingCookies, pendingHeaders)
    return res
  }

  return { supabase, withSession }
}

async function finishSignIn(
  request: NextRequest,
  { supabase, withSession }: ReturnType<typeof createCallbackClient>,
  user: User,
  origin: string,
  nextParam: string | null,
  status = 307
): Promise<NextResponse> {
  // OAuth / magic-link emails are already verified by the provider
  let attributeNewAccount = false
  let offerMarketingPrompt = false
  if (user?.email_confirmed_at || user?.app_metadata?.provider) {
    attributeNewAccount = await isFirstCallbackSignIn(user)
    offerMarketingPrompt = await shouldOfferMarketingPrompt(user)
    const now = new Date().toISOString()
    const { error: profileError } = await supabase
      .from('profiles')
      .update({ email_verified_at: now, updated_at: now })
      .eq('id', user.id)
      .is('email_verified_at', null)
    if (profileError) {
      console.error('Auth callback profile verify update failed:', profileError.message)
    }
  }

  // Prefer ?next= (OAuth/magic-link) so shared URLs survive even if the cookie is missing
  const redirectCookie = request.cookies.get(REDIRECT_COOKIE)?.value
  let fromCookie: string | null = null
  try {
    fromCookie = redirectCookie ? decodeURIComponent(redirectCookie) : null
  } catch {
    fromCookie = null
  }
  const safePath = safeRedirectPath(nextParam) || safeRedirectPath(fromCookie)

  const redirectUrl = new URL(safePath || '/app', origin)
  if (!safePath) redirectUrl.searchParams.set('confirmed', 'true')

  const res = withSession(NextResponse.redirect(redirectUrl, status))
  res.cookies.set(REDIRECT_COOKIE, '', { path: '/', maxAge: 0 })

  if (user?.email) await sendGettingStartedAfterCallback(user)

  if (offerMarketingPrompt) {
    res.cookies.set(MARKETING_PROMPT_COOKIE, '1', { path: '/', maxAge: 24 * 60 * 60, sameSite: 'lax' })
  }

  if (attributeNewAccount) {
    if (request.method === 'POST') {
      // SameSite=Lax attribution cookies are absent on a cross-site post, so apply them on the next page.
      res.cookies.set(PENDING_ATTRIBUTION_COOKIE, '1', { path: '/', maxAge: 10 * 60, sameSite: 'lax' })
    } else {
      await applyCallbackAttribution(request, user.id)
    }
  }
  return res
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  const type = requestUrl.searchParams.get('type') // 'signup', 'recovery', or magic-link email
  const oauthError = requestUrl.searchParams.get('error')
  const errorDescription = requestUrl.searchParams.get('error_description')
  const origin = getRedirectOrigin(request)
  const nextParam = requestUrl.searchParams.get('next')
  const loginFallback = () => {
    const url = new URL('/login', origin)
    const retryPath = safeRedirectPath(nextParam)
    if (retryPath) url.searchParams.set('redirect', retryPath)
    return url
  }

  if (oauthError) {
    const loginUrl = loginFallback()
    loginUrl.searchParams.set('error', oauthError)
    if (errorDescription) {
      loginUrl.searchParams.set('error_description', errorDescription)
    }
    return NextResponse.redirect(loginUrl)
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    const loginUrl = new URL('/login', origin)
    loginUrl.searchParams.set('error', 'auth_failed')
    loginUrl.searchParams.set('error_description', 'Auth is not configured')
    return NextResponse.redirect(loginUrl)
  }

  const tokenHash = requestUrl.searchParams.get('token_hash')
  const otpType = parseEmailOtpType(type)
  if (tokenHash && otpType) {
    const client = createCallbackClient(request, supabaseUrl, supabaseKey)
    const { error, data } = await client.supabase.auth.verifyOtp({
      type: otpType,
      token_hash: tokenHash,
    })

    if (!error && data.session) {
      if (otpType === 'recovery') {
        const resetUrl = new URL('/reset-password', origin)
        return client.withSession(NextResponse.redirect(resetUrl))
      }
      return finishSignIn(request, client, data.session.user, origin, nextParam)
    }

    console.error('Auth callback token verify failed:', error?.message || 'no session')
    const loginUrl = loginFallback()
    loginUrl.searchParams.set('error', 'auth_failed')
    if (error?.message) {
      loginUrl.searchParams.set('error_description', error.message)
    }
    return NextResponse.redirect(loginUrl)
  }

  if (code) {
    const client = createCallbackClient(request, supabaseUrl, supabaseKey)
    const { error, data } = await client.supabase.auth.exchangeCodeForSession(code)

    if (!error && data.session) {
      if (type === 'recovery') {
        const resetUrl = new URL('/reset-password', origin)
        return client.withSession(NextResponse.redirect(resetUrl))
      }
      return finishSignIn(request, client, data.session.user, origin, nextParam)
    }

    console.error('Auth callback exchange failed:', error?.message || 'no session')
    const loginUrl = loginFallback()
    loginUrl.searchParams.set('error', 'auth_failed')
    if (error?.message) {
      loginUrl.searchParams.set('error_description', error.message)
    }
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.redirect(loginFallback())
}

/** Google's sign-in button posts an ID token here in redirect mode. */
export async function POST(request: NextRequest) {
  const origin = getRedirectOrigin(request)
  const form = await request.formData().catch(() => null)
  const field = (name: string) => {
    const value = form?.get(name)
    return typeof value === 'string' ? value : ''
  }

  const nextParam =
    safeRedirectPath(field('state')) || safeRedirectPath(request.cookies.get(GOOGLE_NEXT_COOKIE)?.value)

  const done = (res: NextResponse) => {
    const secure = request.nextUrl.protocol === 'https:'
    for (const name of [GOOGLE_NONCE_COOKIE, GOOGLE_NEXT_COOKIE]) {
      res.cookies.set(name, '', {
        path: GOOGLE_COOKIE_PATH,
        maxAge: 0,
        sameSite: secure ? 'none' : 'lax',
        secure,
      })
    }
    return res
  }

  const fail = (error: string, description?: string) => {
    const loginUrl = new URL('/login', origin)
    if (nextParam) loginUrl.searchParams.set('redirect', nextParam)
    loginUrl.searchParams.set('error', error)
    if (description) loginUrl.searchParams.set('error_description', description)
    return done(NextResponse.redirect(loginUrl, 303))
  }

  const googleError = field('error')
  if (googleError) return fail(googleError === 'access_denied' ? 'access_denied' : 'auth_failed')

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseKey) return fail('auth_failed', 'Auth is not configured')

  const token = field('credential') || field('id_token')
  const nonce = request.cookies.get(GOOGLE_NONCE_COOKIE)?.value
  const csrfBody = field('g_csrf_token')
  const csrfCookie = request.cookies.get('g_csrf_token')?.value
  // Some browsers drop Google's CSRF cookie on this cross-site post; the nonce still binds the request.
  const csrfMismatch = Boolean(csrfBody && csrfCookie && csrfBody !== csrfCookie)

  if (csrfMismatch || !(await isExpectedGoogleCredential(token, nonce))) {
    console.error('Google sign-in callback rejected: missing or mismatched nonce')
    return fail('auth_failed')
  }

  const client = createCallbackClient(request, supabaseUrl, supabaseKey)
  const { error, data } = await client.supabase.auth.signInWithIdToken({
    provider: 'google',
    token,
    nonce,
  })

  if (error || !data.session) {
    console.error('Google sign-in failed:', error?.message || 'no session')
    return fail('auth_failed', error?.message)
  }

  return done(await finishSignIn(request, client, data.session.user, origin, nextParam, 303))
}
