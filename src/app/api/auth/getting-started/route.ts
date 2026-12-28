import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { handleAnonymousUpgrade } from '@/lib/getting-started-email'

export const dynamic = 'force-dynamic'

/** POST /api/auth/getting-started — one-time getting-started email after an anonymous upgrade. */
export async function POST(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth

  const sent = await handleAnonymousUpgrade(auth.user)
  return NextResponse.json({ ok: true, sent })
}
