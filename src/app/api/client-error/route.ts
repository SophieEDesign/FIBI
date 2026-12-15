import { NextRequest, NextResponse } from 'next/server'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

/**
 * Lightweight client error sink for soft launch.
 * Logs only — no storage. Rate-limited. Not a substitute for Sentry.
 */
export async function POST(request: NextRequest) {
  const limited = rateLimit(`client-error:${clientIp(request)}`, { limit: 30, windowMs: 60_000 })
  if (!limited.ok) {
    return NextResponse.json({ ok: false }, { status: 429 })
  }

  try {
    const body = await request.json().catch(() => ({}))
    const message = typeof body?.message === 'string' ? body.message.slice(0, 500) : 'unknown'
    const context = typeof body?.context === 'string' ? body.context.slice(0, 120) : null
    const path = typeof body?.path === 'string' ? body.path.slice(0, 200) : null
    console.error('[client-error]', { message, context, path })
  } catch {
    // ignore
  }

  return NextResponse.json({ ok: true })
}
