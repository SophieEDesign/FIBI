import { NextRequest, NextResponse } from 'next/server'
import { isValidAuthEmail, sendBrandedMagicLink } from '@/lib/auth-emails'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const NEUTRAL_OK = { ok: true }

/**
 * POST /api/auth/magic-link
 * Sends a branded sign-in email. Creates the account when the address is new.
 */
export async function POST(request: NextRequest) {
  const ip = clientIp(request)
  const limited = rateLimit(`magic-link:${ip}`, { limit: 8, windowMs: 60 * 60 * 1000 })
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many tries right now. Come back shortly.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
    )
  }

  let body: { email?: unknown; next?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const email = typeof body.email === 'string' ? body.email.trim() : ''
  if (!email || !isValidAuthEmail(email)) {
    return NextResponse.json({ error: 'Please enter your email address.' }, { status: 400 })
  }

  const emailLimit = rateLimit(`magic-link-email:${email.toLowerCase()}`, {
    limit: 4,
    windowMs: 15 * 60 * 1000,
  })
  if (!emailLimit.ok) {
    return NextResponse.json(
      { error: 'Too many tries right now. Come back shortly.' },
      { status: 429, headers: { 'Retry-After': String(emailLimit.retryAfterSec) } }
    )
  }

  try {
    await sendBrandedMagicLink({
      email,
      origin: request.nextUrl.origin,
      next: typeof body.next === 'string' ? body.next : null,
    })
    return NextResponse.json(NEUTRAL_OK)
  } catch (err) {
    console.error('Magic link email error:', err)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }
}
