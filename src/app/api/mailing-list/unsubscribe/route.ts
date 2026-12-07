import { NextRequest, NextResponse } from 'next/server'
import { unsubscribeFromMailingListByToken } from '@/lib/mailing-list'

export const dynamic = 'force-dynamic'

/**
 * POST /api/mailing-list/unsubscribe?list=…
 * One-click / form unsubscribe for guest mailing list subscribers.
 */
export async function POST(request: NextRequest) {
  const token =
    request.nextUrl.searchParams.get('list') ||
    request.nextUrl.searchParams.get('token') ||
    ''

  let bodyToken = ''
  try {
    const body = await request.json()
    if (typeof body?.list === 'string') bodyToken = body.list
    else if (typeof body?.token === 'string') bodyToken = body.token
  } catch {
    // RFC 8058 one-click may post an empty or simple body
  }

  const listToken = (token || bodyToken).trim()
  if (!listToken) {
    return NextResponse.json({ error: 'Missing unsubscribe token.' }, { status: 400 })
  }

  const result = await unsubscribeFromMailingListByToken(listToken)
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error || "That didn't work. Try again." },
      { status: result.error?.includes('not valid') ? 400 : 500 }
    )
  }

  return NextResponse.json({
    ok: true,
    alreadyUnsubscribed: result.alreadyUnsubscribed,
    message: result.alreadyUnsubscribed
      ? 'You were already unsubscribed.'
      : "You're unsubscribed from product updates.",
  })
}

export async function GET(request: NextRequest) {
  const list = request.nextUrl.searchParams.get('list') || ''
  if (!list) {
    return NextResponse.redirect(new URL('/unsubscribe', request.url))
  }
  return NextResponse.redirect(
    new URL(`/unsubscribe?list=${encodeURIComponent(list)}`, request.url)
  )
}
