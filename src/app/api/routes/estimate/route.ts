import { NextRequest, NextResponse } from 'next/server'
import { estimateRoute, metresToMiles } from '@/lib/costing/providers/route'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

function readPoint(
  value: unknown
): { lat: number; lng: number } | null {
  if (!value || typeof value !== 'object') return null
  const lat = Number((value as { lat?: unknown }).lat)
  const lng = Number((value as { lng?: unknown }).lng)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { lat, lng }
}

/**
 * Live or manual road distance. Server-only Google key.
 * When Google Routes is off or fails, returns estimated:false and no distance
 * unless the caller also sent returnMiles for the manual path.
 */
export async function POST(request: NextRequest) {
  const limited = rateLimit(`routes:${clientIp(request)}`, { limit: 40, windowMs: 60 * 60 * 1000 })
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'That is a lot of route checks. Try again in a little while.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Send the starting point and the place.' }, { status: 400 })
  }

  const raw = body as Record<string, unknown>
  const origin = readPoint(raw.origin)
  const destination = readPoint(raw.destination)
  const originLabel = typeof raw.originLabel === 'string' ? raw.originLabel : null
  const destinationLabel = typeof raw.destinationLabel === 'string' ? raw.destinationLabel : null
  const returnMiles =
    raw.returnMiles == null || raw.returnMiles === ''
      ? null
      : Number(raw.returnMiles)

  if (!origin && !originLabel && returnMiles == null) {
    return NextResponse.json({ error: 'Add a starting point.' }, { status: 400 })
  }
  if (!destination && !destinationLabel && returnMiles == null) {
    return NextResponse.json({ error: 'Add the place you are going to.' }, { status: 400 })
  }

  const enabled = process.env.ENABLE_GOOGLE_ROUTES === 'true'
  const hasKey = Boolean(process.env.GOOGLE_ROUTES_API_KEY)

  const result = await estimateRoute({
    origin,
    destination,
    originLabel,
    destinationLabel,
    returnMiles: Number.isFinite(returnMiles as number) ? (returnMiles as number) : null,
    mode: 'car',
  })

  if (!result) {
    return NextResponse.json({
      route: null,
      liveEnabled: enabled && hasKey,
      message: enabled && hasKey
        ? 'We could not get a live route. Keep the estimate, or type the miles.'
        : 'Live routes are off. Use the estimated road distance, or type the miles.',
    })
  }

  const oneWayMiles = result.roundTrip
    ? metresToMiles(result.distanceMetres) / 2
    : metresToMiles(result.distanceMetres)

  return NextResponse.json({
    route: {
      ...result,
      oneWayMiles: Math.round(oneWayMiles * 10) / 10,
      driveMinutesOneWay:
        result.durationSeconds != null ? Math.round(result.durationSeconds / 60) : null,
    },
    liveEnabled: enabled && hasKey,
  })
}
