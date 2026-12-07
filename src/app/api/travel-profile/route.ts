import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { lookupUkPostcode } from '@/lib/postcodes'
import { rateLimit } from '@/lib/rate-limit'
import {
  parseTravelProfileInput,
  rowToTravelProfile,
  travelProfileToRow,
} from '@/lib/travel-profile'

export const dynamic = 'force-dynamic'

function schemaMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  const message = error.message ?? ''
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /travel_profiles|schema cache/i.test(message)
  )
}

export async function GET(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth

  const { data, error } = await auth.supabase
    .from('travel_profiles')
    .select('*')
    .eq('user_id', auth.userId)
    .eq('is_default', true)
    .maybeSingle()

  if (schemaMissing(error)) {
    return NextResponse.json(
      { error: 'Travel profiles are not in this database yet.', profile: null },
      { status: 503 }
    )
  }
  if (error) {
    console.error('travel profile read failed', error.code)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }

  return NextResponse.json({ profile: data ? rowToTravelProfile(data) : null })
}

export async function PUT(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth

  const limited = rateLimit(`travel-profile:${auth.userId}`, {
    limit: 60,
    windowMs: 60 * 60 * 1000,
  })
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
    return NextResponse.json({ error: 'That profile could not be read.' }, { status: 400 })
  }

  const parsed = parseTravelProfileInput(body)
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 })
  }

  const existing = await auth.supabase
    .from('travel_profiles')
    .select('id, origin_postcode, origin_latitude, origin_longitude')
    .eq('user_id', auth.userId)
    .eq('is_default', true)
    .maybeSingle()

  if (schemaMissing(existing.error)) {
    return NextResponse.json(
      { error: 'Travel profiles are not in this database yet. Apply migration 063 on development first.' },
      { status: 503 }
    )
  }
  if (existing.error) {
    console.error('travel profile lookup failed', existing.error.code)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }

  let latitude: number | null = null
  let longitude: number | null = null
  if (parsed.value.originPostcode) {
    const point = await lookupUkPostcode(parsed.value.originPostcode)
    const samePostcode = existing.data?.origin_postcode === parsed.value.originPostcode
    if (point) {
      latitude = point.latitude
      longitude = point.longitude
    } else if (samePostcode && existing.data?.origin_latitude != null && existing.data?.origin_longitude != null) {
      latitude = Number(existing.data.origin_latitude)
      longitude = Number(existing.data.origin_longitude)
    }
  }

  const row = travelProfileToRow(auth.userId, parsed.value, { latitude, longitude })

  const write = existing.data
    ? await auth.supabase
        .from('travel_profiles')
        .update(row)
        .eq('id', existing.data.id)
        .eq('user_id', auth.userId)
        .select('*')
        .single()
    : await auth.supabase.from('travel_profiles').insert(row).select('*').single()

  if (schemaMissing(write.error)) {
    return NextResponse.json(
      { error: 'Travel profiles are not in this database yet. Apply migration 063 on development first.' },
      { status: 503 }
    )
  }
  if (write.error || !write.data) {
    console.error('travel profile write failed', write.error?.code)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }

  return NextResponse.json({ profile: rowToTravelProfile(write.data) })
}

export async function DELETE(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth

  const { error } = await auth.supabase
    .from('travel_profiles')
    .delete()
    .eq('user_id', auth.userId)
    .eq('is_default', true)

  if (schemaMissing(error)) {
    return NextResponse.json({ error: 'Travel profiles are not in this database yet.' }, { status: 503 })
  }
  if (error) {
    console.error('travel profile delete failed', error.code)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
