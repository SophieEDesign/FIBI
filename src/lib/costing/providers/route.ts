import type { RouteLatLng, RouteProvider, RouteQuery, RouteResult } from '@/lib/costing/types'

const METRES_PER_MILE = 1609.344
const ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes'
const FIELD_MASK = 'routes.duration,routes.distanceMeters'

/** Uses a distance the user typed. It does not call a routing service. */
export class ManualRouteProvider implements RouteProvider {
  readonly id = 'manual'

  async estimate(input: RouteQuery): Promise<RouteResult | null> {
    if (input.returnMiles == null || !(input.returnMiles >= 0)) return null
    return {
      distanceMetres: Math.round(input.returnMiles * METRES_PER_MILE),
      durationSeconds: null,
      roundTrip: true,
      source: 'manual',
      checkedAt: new Date().toISOString(),
      tollEstimatePence: null,
      currency: 'GBP',
      label: 'Manual return distance. This is not a live route.',
    }
  }
}

function waypointFrom(point: RouteLatLng | null | undefined, label: string | null | undefined) {
  if (point && Number.isFinite(point.lat) && Number.isFinite(point.lng)) {
    return {
      location: {
        latLng: { latitude: point.lat, longitude: point.lng },
      },
    }
  }
  const address = label?.trim()
  if (address) return { address }
  return null
}

function parseDurationSeconds(duration: unknown): number | null {
  if (typeof duration === 'number' && Number.isFinite(duration)) return Math.round(duration)
  if (typeof duration === 'string') {
    const match = duration.match(/^(\d+(?:\.\d+)?)s$/)
    if (match) return Math.round(Number(match[1]))
  }
  return null
}

type FetchLike = typeof fetch

/**
 * Live Google Routes (computeRoutes) for a car journey.
 * Stays silent when the key or flag is missing. Never invents a distance.
 */
export class GoogleRoutesProvider implements RouteProvider {
  readonly id = 'google_routes'

  constructor(
    private readonly apiKey: string | undefined,
    private readonly enabled: boolean,
    private readonly fetchImpl: FetchLike = fetch
  ) {}

  async estimate(input: RouteQuery): Promise<RouteResult | null> {
    if (!this.apiKey || !this.enabled || input.mode !== 'car') return null

    const origin = waypointFrom(input.origin, input.originLabel)
    const destination = waypointFrom(input.destination, input.destinationLabel)
    if (!origin || !destination) return null

    try {
      const response = await this.fetchImpl(ROUTES_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.apiKey,
          'X-Goog-FieldMask': FIELD_MASK,
        },
        body: JSON.stringify({
          origin,
          destination,
          travelMode: 'DRIVE',
          routingPreference: 'TRAFFIC_UNAWARE',
          languageCode: 'en-GB',
          regionCode: 'GB',
          units: 'IMPERIAL',
        }),
      })

      if (!response.ok) {
        console.debug('Google Routes failed', response.status)
        return null
      }

      const body = (await response.json()) as {
        routes?: Array<{ distanceMeters?: number; duration?: string }>
      }
      const route = body.routes?.[0]
      const metres = route?.distanceMeters
      if (metres == null || !(metres > 0)) return null

      return {
        distanceMetres: Math.round(metres),
        durationSeconds: parseDurationSeconds(route?.duration),
        roundTrip: false,
        source: 'google_routes',
        checkedAt: new Date().toISOString(),
        tollEstimatePence: null,
        currency: 'GBP',
        label: 'Live road distance from Google Routes. One way. Tolls are not included.',
      }
    } catch (error) {
      console.debug('Google Routes error', error)
      return null
    }
  }
}

export function createRouteProvider(fetchImpl: FetchLike = fetch): RouteProvider {
  const apiKey = process.env.GOOGLE_ROUTES_API_KEY
  const enabled = process.env.ENABLE_GOOGLE_ROUTES === 'true'
  if (apiKey && enabled) return new GoogleRoutesProvider(apiKey, true, fetchImpl)
  return new ManualRouteProvider()
}

/** Try the live router when enabled, otherwise the manual typed distance. */
export async function estimateRoute(
  query: RouteQuery,
  fetchImpl: FetchLike = fetch
): Promise<RouteResult | null> {
  const apiKey = process.env.GOOGLE_ROUTES_API_KEY
  const enabled = process.env.ENABLE_GOOGLE_ROUTES === 'true'
  if (apiKey && enabled) {
    const live = await new GoogleRoutesProvider(apiKey, true, fetchImpl).estimate(query)
    if (live) return live
  }
  return new ManualRouteProvider().estimate(query)
}

export function metresToMiles(metres: number): number {
  return metres / METRES_PER_MILE
}
