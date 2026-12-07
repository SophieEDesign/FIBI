import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { CALCULATION_VERSION, calculateCost, parseCostEstimateInput } from '@/lib/costing'
import { rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

function schemaMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  const message = error.message ?? ''
  return error.code === '42P01' || error.code === 'PGRST205' || /cost_scenarios|schema cache/i.test(message)
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth

  const limited = rateLimit(`cost-estimate:${auth.userId}`, {
    limit: 60,
    windowMs: 60 * 60 * 1000,
  })
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many estimates. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'That estimate could not be read.' }, { status: 400 })
  }

  const raw = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const parsed = parseCostEstimateInput(raw)
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 })
  }

  const savedItemId = typeof raw.savedItemId === 'string' ? raw.savedItemId : null
  const itineraryId = typeof raw.itineraryId === 'string' ? raw.itineraryId : null
  if (raw.save === true && !savedItemId && !itineraryId) {
    return NextResponse.json({ error: 'Choose something to attach this estimate to.' }, { status: 400 })
  }

  if (savedItemId) {
    const owned = await auth.supabase
      .from('saved_items')
      .select('id')
      .eq('id', savedItemId)
      .eq('user_id', auth.userId)
      .maybeSingle()
    if (owned.error || !owned.data) {
      return NextResponse.json({ error: 'That saved experience could not be found.' }, { status: 404 })
    }
  }

  if (itineraryId) {
    const owned = await auth.supabase
      .from('itineraries')
      .select('id')
      .eq('id', itineraryId)
      .eq('user_id', auth.userId)
      .maybeSingle()
    if (owned.error || !owned.data) {
      return NextResponse.json({ error: 'That plan could not be found.' }, { status: 404 })
    }
  }

  const estimate = calculateCost(parsed.value)
  let scenarioId: string | null = null

  if (raw.save === true) {
    const profile = await auth.supabase
      .from('travel_profiles')
      .select('id')
      .eq('user_id', auth.userId)
      .eq('is_default', true)
      .maybeSingle()

    const inserted = await auth.supabase
      .from('cost_scenarios')
      .insert({
        user_id: auth.userId,
        saved_item_id: savedItemId,
        itinerary_id: itineraryId,
        travel_profile_id: profile.data?.id ?? null,
        currency: 'GBP',
        adults: parsed.value.party.adults,
        child_ages: parsed.value.party.childAges,
        nights: parsed.value.nights,
        transport_mode: parsed.value.transport ?? 'car',
        return_journey: parsed.value.distanceIsReturn,
        distance_miles: parsed.value.distanceMiles,
        route_source: parsed.value.routeSource,
        inputs: parsed.value,
        result: estimate,
        total_low_pence: estimate.totalLowPence,
        total_high_pence: estimate.totalHighPence,
        complete: estimate.complete,
        calculation_version: CALCULATION_VERSION,
      })
      .select('id')
      .single()

    if (schemaMissing(inserted.error)) {
      return NextResponse.json({
        estimate,
        scenarioId: null,
        warning: 'This estimate is ready. Saving it needs the new database migration on this project.',
      })
    }
    if (inserted.error || !inserted.data) {
      console.error('cost scenario save failed', inserted.error?.code)
      return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
    }
    scenarioId = inserted.data.id
  }

  return NextResponse.json({ estimate, scenarioId })
}
