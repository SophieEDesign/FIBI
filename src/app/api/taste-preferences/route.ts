import { NextRequest, NextResponse } from 'next/server'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { requireUser } from '@/lib/auth'
import { columnMissing } from '@/lib/discover/for-you'
import { parseTastePreferences, readTastePreferences } from '@/lib/discover/taste'
import { rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const UNAVAILABLE = 'Taste picks are not available yet.'
const FAILED = "That didn't work. Try again."

async function requireMember(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth
  if (isAnonymousUser(auth.user)) {
    return NextResponse.json({ error: 'Sign in to save your picks.' }, { status: 403 })
  }
  return auth
}

export async function GET(request: NextRequest) {
  const auth = await requireMember(request)
  if (auth instanceof NextResponse) return auth

  const { data, error } = await auth.supabase
    .from('profiles')
    .select('taste_preferences')
    .eq('id', auth.userId)
    .maybeSingle()

  if (columnMissing(error)) return NextResponse.json({ error: UNAVAILABLE, chips: [] }, { status: 503 })
  if (error) {
    console.error('taste preferences read failed', error.code)
    return NextResponse.json({ error: FAILED }, { status: 500 })
  }
  return NextResponse.json({ chips: readTastePreferences(data?.taste_preferences) })
}

export async function PUT(request: NextRequest) {
  const auth = await requireMember(request)
  if (auth instanceof NextResponse) return auth

  const limited = rateLimit(`taste-preferences:${auth.userId}`, { limit: 120, windowMs: 60 * 60 * 1000 })
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many updates. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Those picks could not be read.' }, { status: 400 })
  }

  const parsed = parseTastePreferences(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const { data, error } = await auth.supabase
    .from('profiles')
    .update({
      taste_preferences: { chips: parsed.chips },
      taste_preferences_updated_at: new Date().toISOString(),
    })
    .eq('id', auth.userId)
    .select('taste_preferences')
    .maybeSingle()

  if (columnMissing(error)) return NextResponse.json({ error: UNAVAILABLE }, { status: 503 })
  if (error || !data) {
    console.error('taste preferences write failed', error?.code)
    return NextResponse.json({ error: FAILED }, { status: 500 })
  }
  return NextResponse.json({ chips: readTastePreferences(data.taste_preferences) })
}
