import { NextRequest, NextResponse } from 'next/server'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { runDiscover } from '@/lib/discover/parse'

export const dynamic = 'force-dynamic'

/**
 * Public experience search. No account needed.
 * Prices are labelled estimates from the FIBI catalogue. Nothing here calls a paid service.
 * The only outside call is the free Postcodes.io lookup for the starting point.
 */
export async function GET(request: NextRequest) {
  const limited = rateLimit(`discover:${clientIp(request)}`, { limit: 60, windowMs: 60 * 60 * 1000 })
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'That is a lot of searches. Try again in a little while.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
    )
  }

  const response = await runDiscover(request.nextUrl.searchParams)
  return NextResponse.json(response, { headers: { 'Cache-Control': 'no-store' } })
}
