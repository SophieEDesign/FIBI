import { NextRequest, NextResponse } from 'next/server'
import { locateOrigin } from '@/lib/discover/locate'
import { totalForTrip } from '@/lib/costing/trip-places'
import { tripTotalLabel, tripTotalNote } from '@/lib/costing/trip-total'
import type { TravelProfile } from '@/lib/travel-profile'
import type { SavedItem } from '@/types/database'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

/**
 * Estimate a trip for the viewer using their starting point and party.
 * Does not read or modify the original board, travel profiles, or cost scenarios.
 */
export async function POST(request: NextRequest) {
  const ip = clientIp(request)
  const limited = rateLimit(`personalise-cost:${ip}`, { limit: 30, windowMs: 60_000 })
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many requests. Try again shortly.' }, { status: 429 })
  }

  try {
    const body = await request.json()
    const from = typeof body.from === 'string' ? body.from.trim() : ''
    const adults = Math.max(1, Math.min(12, Number(body.adults) || 2))
    const childAges = Array.isArray(body.childAges)
      ? body.childAges.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n) && n >= 0 && n < 18).slice(0, 8)
      : []

    const placesRaw = Array.isArray(body.places) ? body.places : []
    if (!from) {
      return NextResponse.json({ error: 'Add a starting postcode or town.' }, { status: 400 })
    }
    if (placesRaw.length === 0) {
      return NextResponse.json({ error: 'No places to estimate.' }, { status: 400 })
    }

    const origin = await locateOrigin(from)
    if (!origin) {
      return NextResponse.json(
        { error: "We couldn't find that starting point. Try a UK postcode such as SO50 5AA." },
        { status: 400 }
      )
    }

    const places: SavedItem[] = placesRaw.slice(0, 40).map((p: Record<string, unknown>, index: number) => ({
      id: typeof p.id === 'string' ? p.id : `viewer-${index}`,
      user_id: '',
      url: typeof p.url === 'string' ? p.url : '',
      platform: typeof p.platform === 'string' ? p.platform : 'web',
      title: (p.title as string) ?? null,
      description: null,
      thumbnail_url: null,
      screenshot_url: null,
      location_country: (p.location_country as string) ?? null,
      location_city: (p.location_city as string) ?? null,
      place_name: (p.place_name as string) ?? null,
      place_id: null,
      latitude: p.latitude != null ? Number(p.latitude) : null,
      longitude: p.longitude != null ? Number(p.longitude) : null,
      formatted_address: null,
      category: (p.category as string) ?? null,
      status: null,
      notes: null,
      planned_date: (p.planned_date as string) ?? null,
      itinerary_id: null,
      trip_position: index,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      experience_kind: (p.experience_kind as string) ?? null,
      experience_id: (p.experience_id as string) ?? null,
    }))

    const profile: TravelProfile = {
      id: 'viewer-ephemeral',
      label: 'Viewer',
      isDefault: true,
      originPostcode: origin.label,
      originTown: null,
      originCountry: 'GB',
      originLatitude: origin.lat,
      originLongitude: origin.lng,
      currency: 'GBP',
      adults,
      childAges,
      transportPreference: 'car',
      preferredAirports: [],
      preferredStations: [],
      preferredPorts: [],
      vehicleFuelType: 'petrol',
      vehicleMpg: null,
      vehicleKwhPer100km: null,
      fuelPricePencePerLitre: null,
      electricityPricePencePerKwh: null,
      vehicleCount: 1,
      foodAllowancePence: null,
      accommodationType: null,
      accommodationBudgetPence: null,
    }

    // Empty scenarios: estimate from place metadata + viewer origin only.
    const total = totalForTrip(places, profile, {})

    return NextResponse.json({
      label: tripTotalLabel(total),
      note: tripTotalNote(total),
      complete: total.complete,
      confidence: total.confidence,
      knownLowPence: total.knownLowPence,
      knownHighPence: total.knownHighPence,
      perPersonLowPence: total.perPersonLowPence,
      perPersonHighPence: total.perPersonHighPence,
      partySize: total.partySize,
      assumptions: [
        ...total.assumptions,
        'Estimated for you from your starting point. The original board is unchanged.',
      ],
      originLabel: origin.label,
    })
  } catch (err) {
    console.error('[personalise-cost]', err)
    return NextResponse.json({ error: 'Could not estimate this trip.' }, { status: 500 })
  }
}
