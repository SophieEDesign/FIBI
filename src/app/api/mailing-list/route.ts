import { NextRequest, NextResponse } from 'next/server'
import {
  isValidMailingListEmail,
  subscribeToMailingList,
  type MailingListSource,
} from '@/lib/mailing-list'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const VALID_SOURCES = new Set<MailingListSource>(['popup', 'footer', 'admin', 'import'])

// Same answer for every address, so the form doesn't reveal who is on the list.
const NEUTRAL_RESPONSE = {
  ok: true,
  message: "Check your inbox. If this address can join, there's a link to confirm.",
}

/**
 * POST /api/mailing-list — public signup for occasional product updates.
 * Body: { email, source?, website? } — `website` is a honeypot.
 */
export async function POST(request: NextRequest) {
  const ip = clientIp(request)
  const rl = rateLimit(`mailing-list:${ip}`, { limit: 8, windowMs: 60 * 60 * 1000 })
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many tries right now. Come back shortly.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    )
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  // Honeypot — bots fill hidden fields; humans leave them empty.
  const honeypot = typeof body.website === 'string' ? body.website.trim() : ''
  if (honeypot) {
    return NextResponse.json(NEUTRAL_RESPONSE)
  }

  const email = typeof body.email === 'string' ? body.email : ''
  if (!email.trim() || !isValidMailingListEmail(email)) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
  }

  const sourceRaw = typeof body.source === 'string' ? body.source : 'popup'
  const source: MailingListSource = VALID_SOURCES.has(sourceRaw as MailingListSource)
    ? (sourceRaw as MailingListSource)
    : 'popup'

  // Public callers cannot use admin/import sources.
  const safeSource: MailingListSource =
    source === 'admin' || source === 'import' ? 'popup' : source

  try {
    const result = await subscribeToMailingList(email, safeSource)
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || "That didn't work. Try again." },
        { status: 500 }
      )
    }
    return NextResponse.json(NEUTRAL_RESPONSE)
  } catch (err) {
    console.error('[mailing-list] POST', err)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }
}
