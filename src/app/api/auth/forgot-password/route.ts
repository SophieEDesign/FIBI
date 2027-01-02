import { NextRequest, NextResponse } from 'next/server'
import { isValidAuthEmail, sendBrandedPasswordReset } from '@/lib/auth-emails'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

/**
 * POST /api/auth/forgot-password
 * Sends a branded reset email. Always returns the same success when the address is valid.
 */
export async function POST(request: NextRequest) {
  const ip = clientIp(request)
  const limited = rateLimit(`forgot-password:${ip}`, { limit: 8, windowMs: 60 * 60 * 1000 })
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many tries right now. Come back shortly.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
    )
  }

  let body: { email?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const email = typeof body.email === 'string' ? body.email.trim() : ''
  if (!email || !isValidAuthEmail(email)) {
    return NextResponse.json({ error: 'Please enter your email address.' }, { status: 400 })
  }

  try {
    await sendBrandedPasswordReset({
      email,
      origin: request.nextUrl.origin,
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('Password reset email error:', err)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }
}
