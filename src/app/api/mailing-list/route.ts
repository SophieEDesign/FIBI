import { NextRequest, NextResponse } from 'next/server'
import {
  isValidMailingListEmail,
  subscribeToMailingList,
  type MailingListSource,
} from '@/lib/mailing-list'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const VALID_SOURCES = new Set<MailingListSource>(['popup', 'footer', 'admin', 'import'])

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
    return NextResponse.json({ ok: true, alreadySubscribed: false })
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
    return NextResponse.json({
      ok: true,
      alreadySubscribed: result.alreadySubscribed,
      message: result.alreadySubscribed
        ? "You're already on the list."
        : "You're on the list. We'll be in touch when there's something useful.",
    })
  } catch (err) {
    console.error('[mailing-list] POST', err)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }
}
