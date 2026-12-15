import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { suggestDayPlan } from '@/lib/trip-suggest'

export const dynamic = 'force-dynamic'

/**
 * Optional itinerary suggestion from existing saved places.
 * Deterministic geography only — does not invent prices or bookings.
 */
export async function POST(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth

  try {
    const body = await request.json()
    const places = Array.isArray(body.places) ? body.places : []
    if (places.length === 0) {
      return NextResponse.json({ error: 'Add some places first.' }, { status: 400 })
    }

    const days = suggestDayPlan(
      places.map((p: Record<string, unknown>) => ({
        id: String(p.id),
        title: typeof p.title === 'string' ? p.title : null,
        latitude: p.latitude != null ? Number(p.latitude) : null,
        longitude: p.longitude != null ? Number(p.longitude) : null,
        planned_date: typeof p.planned_date === 'string' ? p.planned_date : null,
      })),
      { placesPerDay: Number(body.placesPerDay) || 3 }
    )

    return NextResponse.json({
      days,
      note: 'Suggested by proximity. Move places around to suit opening times and your pace.',
    })
  } catch (err) {
    console.error('[suggest-days]', err)
    return NextResponse.json({ error: 'Could not suggest a plan.' }, { status: 500 })
  }
}
