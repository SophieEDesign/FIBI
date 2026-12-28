import { NextRequest, NextResponse } from 'next/server'
import { locateOrigin } from '@/lib/discover/locate'
import { tripTotalLabel, tripTotalNote } from '@/lib/costing/trip-total'
import { defaultViewerOptions, estimateViewerTrip, toViewerPlaces } from '@/lib/costing/viewer-trip'
import type { CanonicalExperienceCostBaseline } from '@/lib/experiences/mappers'
import { fetchCanonicalBaselines } from '@/lib/experiences/repository'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

/**
 * Estimate a trip for the viewer using their starting point and party.
 * Reads public directory prices only. Never reads or changes the original board,
 * travel profiles, or cost scenarios.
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
    const adults = Math.max(1, Math.min(12, Math.round(Number(body.adults)) || 2))
    const childAges: number[] = Array.isArray(body.childAges)
      ? body.childAges.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n) && n >= 0 && n < 18).slice(0, 8)
      : []

    const placesRaw = Array.isArray(body.places) ? body.places : []
    if (!from) {
      return NextResponse.json({ error: 'Add a starting postcode or town.' }, { status: 400 })
    }
    if (placesRaw.length === 0) {
      return NextResponse.json({ error: 'No places to estimate.' }, { status: 400 })
    }

    const places = toViewerPlaces(placesRaw)
    const directoryKeys = places.flatMap((p) => [p.experience_id, p.experience_slug]).filter((k): k is string => Boolean(k))
    const [origin, directory] = await Promise.all([locateOrigin(from), fetchCanonicalBaselines(directoryKeys)])
    if (!origin) {
      return NextResponse.json(
        { error: "We couldn't find that starting point. Try a UK postcode such as SO50 5AA." },
        { status: 400 }
      )
    }

    const baselines: Record<string, CanonicalExperienceCostBaseline> = {}
    for (const place of places) {
      const baseline =
        (place.experience_id && directory.get(place.experience_id)) ||
        (place.experience_slug && directory.get(place.experience_slug)) ||
        null
      if (baseline) baselines[place.id] = baseline
    }

    const viewerOrigin = { label: origin.label, lat: origin.lat, lng: origin.lng }
    const trip = estimateViewerTrip(places, viewerOrigin, baselines, defaultViewerOptions(adults, childAges))
    const { total } = trip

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
        ...trip.assumptions,
        'Estimated for you from your starting point. The original board is unchanged.',
      ],
      originLabel: origin.label,
      origin: viewerOrigin,
      baselines,
    })
  } catch (err) {
    console.error('[personalise-cost]', err)
    return NextResponse.json({ error: 'Could not estimate this trip.' }, { status: 500 })
  }
}
