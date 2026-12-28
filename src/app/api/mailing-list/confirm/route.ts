import { NextRequest, NextResponse } from 'next/server'
import { confirmMailingListSubscription } from '@/lib/mailing-list'

export const dynamic = 'force-dynamic'

/** POST /api/mailing-list/confirm — finish double opt-in. Body: { token } */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}))
  const token = typeof body?.token === 'string' ? body.token : ''
  if (!token.trim()) {
    return NextResponse.json({ error: 'That link is not valid.' }, { status: 400 })
  }

  try {
    const result = await confirmMailingListSubscription(token)
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || "That didn't work. Try again." },
        { status: result.error?.includes('not valid') ? 400 : 500 }
      )
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[mailing-list] confirm', err)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }
}
