import type { RouteProvider, RouteQuery, RouteResult } from '@/lib/costing/types'

const METRES_PER_MILE = 1609.344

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

/**
 * Live Google Routes calls stay off until a key exists and the owner turns the flag on.
 * This adapter does not send a request.
 */
export class GoogleRoutesProvider implements RouteProvider {
  readonly id = 'google_routes'

  constructor(
    private readonly apiKey: string | undefined,
    private readonly enabled: boolean
  ) {}

  async estimate(_input: RouteQuery): Promise<RouteResult | null> {
    if (!this.apiKey || !this.enabled) return null
    return null
  }
}

export function createRouteProvider(): RouteProvider {
  const apiKey = process.env.GOOGLE_ROUTES_API_KEY
  const enabled = process.env.ENABLE_GOOGLE_ROUTES === 'true'
  if (apiKey && enabled) return new GoogleRoutesProvider(apiKey, true)
  return new ManualRouteProvider()
}
