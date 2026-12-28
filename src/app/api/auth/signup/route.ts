import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase } from '@/lib/admin'
import {
  validateEmailPattern,
  validateRateLimit,
  validateCaptcha,
  logBlockedAttempt,
  recordSignupAttempt,
} from '@/lib/signupProtection'
import { createConfirmEmailToken } from '@/lib/confirm-email-token'
import { sendConfirmEmail } from '@/lib/email-templates'
import { applySignupGuideAttribution } from '@/lib/apply-signup-guide-attribution'
import { applySignupUtmAttribution } from '@/lib/apply-signup-utm-attribution'
import { UTM_ATTR_COOKIE } from '@/lib/utm-attribution'
import { sendGettingStartedEmail } from '@/lib/getting-started-email'

export const dynamic = 'force-dynamic'

function getClientIp(request: NextRequest): string | null {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() ?? null
  }
  return request.headers.get('x-real-ip') ?? null
}

function getRedirectUrl(request: NextRequest): string {
  const origin = request.nextUrl.origin
  return `${origin}/auth/callback`
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const userAgent = request.headers.get('user-agent') ?? null

  let body: {
    email?: string
    password?: string
    captchaToken?: string
    marketingOptIn?: boolean
    fromGuide?: string
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 }
    )
  }

  const email = typeof body.email === 'string' ? body.email.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const captchaToken = typeof body.captchaToken === 'string' ? body.captchaToken : null
  const marketingOptIn = typeof body.marketingOptIn === 'boolean' ? body.marketingOptIn : false
  const fromGuide =
    typeof body.fromGuide === 'string' ? body.fromGuide.trim() : ''
  const cookieGuideId = request.cookies.get('fibi_guide_attr')?.value?.trim() || ''
  const guideAttribution = fromGuide || cookieGuideId

  if (!email || !password) {
    return NextResponse.json(
      { error: 'Email and password are required.' },
      { status: 400 }
    )
  }

  if (password.length < 6) {
    return NextResponse.json(
      { error: 'Password must be at least 6 characters long.' },
      { status: 400 }
    )
  }

  // 1) Rate limit (2/min, 5/hour)
  const rateLimit = await validateRateLimit(ip)
  if (!rateLimit.allowed) {
    await logBlockedAttempt({
      email,
      ip_address: ip,
      user_agent: userAgent,
      blocked_reason: rateLimit.reasonCode ?? 'rate_limit',
    })
    return NextResponse.json(
      { error: rateLimit.reason },
      { status: 429 }
    )
  }

  // 2) Email pattern (disposable, SMS gateway, excessive dots)
  const emailValidation = validateEmailPattern(email)
  if (!emailValidation.valid) {
    await logBlockedAttempt({
      email,
      ip_address: ip,
      user_agent: userAgent,
      blocked_reason: 'email_pattern',
    })
    return NextResponse.json(
      { error: emailValidation.reason },
      { status: 400 }
    )
  }

  // 3) CAPTCHA
  const captchaResult = await validateCaptcha(captchaToken, ip)
  if (!captchaResult.valid) {
    await logBlockedAttempt({
      email,
      ip_address: ip,
      user_agent: userAgent,
      blocked_reason: 'captcha_failed',
    })
    return NextResponse.json(
      { error: captchaResult.reason },
      { status: 400 }
    )
  }

  // Record attempt for rate limiting (before createUser so we count even if Supabase fails)
  await recordSignupAttempt(ip)

  const redirectUrl = getRedirectUrl(request)
  const supabase = getAdminSupabase()

  type CreateUserOptions = Parameters<typeof supabase.auth.admin.createUser>[0]
  // email_confirm: true so users can log in immediately; confirm link only updates banner / profiles.email_verified_at
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    email_redirect_to: redirectUrl,
  } as CreateUserOptions)

  if (error) {
    // Do not log as blocked - we already recorded the attempt; user may retry with same email
    const message = error.message ?? 'Sign up failed. Please try again.'
    if (
      message.includes('already registered') ||
      message.includes('already been registered') ||
      message.includes('already exists') ||
      message.includes('User already registered')
    ) {
      return NextResponse.json(
        { error: 'An account with this email already exists. Please sign in instead.' },
        { status: 409 }
      )
    }
    return NextResponse.json(
      { error: message },
      { status: 400 }
    )
  }

  if (!data?.user) {
    return NextResponse.json(
      { error: 'Sign up completed but something went wrong. Please try signing in.' },
      { status: 500 }
    )
  }

  // Set marketing preference (trigger already created profile with default false).
  // Explicit opt-in clears any prior PECR suppression for this email.
  try {
    if (marketingOptIn) {
      const { applyMarketingOptIn } = await import('@/lib/marketing-unsubscribe')
      await applyMarketingOptIn(data.user.id, 'signup')
    } else {
      await supabase
        .from('profiles')
        .update({ marketing_opt_in: false, updated_at: new Date().toISOString() })
        .eq('id', data.user.id)
    }
  } catch (profileErr) {
    const msg = profileErr instanceof Error ? profileErr.message : String(profileErr)
    console.warn('Signup: could not set marketing_opt_in on profile:', msg)
  }

  try {
    await applySignupGuideAttribution(supabase, data.user.id, guideAttribution)
  } catch (attrErr) {
    const msg = attrErr instanceof Error ? attrErr.message : String(attrErr)
    console.warn('Signup: could not set guide attribution:', msg)
  }

  await applySignupUtmAttribution(supabase, data.user.id, request.cookies.get(UTM_ATTR_COOKIE)?.value)

  // Send confirmation email (soft verify – user can use app immediately)
  let confirmationSent = false
  try {
    const origin = request.nextUrl.origin
    const token = createConfirmEmailToken(data.user.id)
    const confirmUrl = `${origin}/api/confirm-email?token=${encodeURIComponent(token)}`
    await sendConfirmEmail({ to: email, confirmUrl })
    confirmationSent = true
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.warn('Signup: confirmation email not sent:', message)
    // Don't fail signup – user can still use app
  }

  await sendGettingStartedEmail(data.user)

  return NextResponse.json({
    message: confirmationSent
      ? "Account created! You can sign in now. We've sent an email to confirm your address."
      : 'Account created! You can sign in now.',
  })
}
