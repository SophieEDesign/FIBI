import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  GoogleRoutesProvider,
  ManualRouteProvider,
  createRouteProvider,
  estimateRoute,
  metresToMiles,
} from '@/lib/costing/providers/route'

const ORIGIN = { lat: 50.9697, lng: -1.3504 }
const DEST = { lat: 51.1789, lng: -1.8262 }

afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.GOOGLE_ROUTES_API_KEY
  delete process.env.ENABLE_GOOGLE_ROUTES
})

describe('ManualRouteProvider', () => {
  it('uses the typed return miles', async () => {
    const result = await new ManualRouteProvider().estimate({
      returnMiles: 100,
      mode: 'car',
    })
    expect(result?.source).toBe('manual')
    expect(result?.roundTrip).toBe(true)
    expect(result?.distanceMetres).toBe(Math.round(100 * 1609.344))
  })
})

describe('GoogleRoutesProvider', () => {
  it('returns null when the flag is off', async () => {
    const fetchImpl = vi.fn()
    const result = await new GoogleRoutesProvider('key', false, fetchImpl).estimate({
      origin: ORIGIN,
      destination: DEST,
      mode: 'car',
    })
    expect(result).toBeNull()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('returns null when the key is missing', async () => {
    const fetchImpl = vi.fn()
    const result = await new GoogleRoutesProvider(undefined, true, fetchImpl).estimate({
      origin: ORIGIN,
      destination: DEST,
      mode: 'car',
    })
    expect(result).toBeNull()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('maps a successful computeRoutes response to a one-way live result', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ routes: [{ distanceMeters: 16093, duration: '1800s' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    )
    const result = await new GoogleRoutesProvider('test-key', true, fetchImpl).estimate({
      origin: ORIGIN,
      destination: DEST,
      mode: 'car',
    })
    expect(fetchImpl).toHaveBeenCalledOnce()
    const call = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(call[1].headers).toMatchObject({
      'X-Goog-Api-Key': 'test-key',
    })
    expect(result?.source).toBe('google_routes')
    expect(result?.roundTrip).toBe(false)
    expect(result?.distanceMetres).toBe(16093)
    expect(result?.durationSeconds).toBe(1800)
    expect(result?.tollEstimatePence).toBeNull()
    expect(result?.label).toMatch(/Google Routes/i)
    expect(metresToMiles(16093)).toBeCloseTo(10, 0)
  })

  it('returns null when the API fails', async () => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 403 }))
    const result = await new GoogleRoutesProvider('test-key', true, fetchImpl).estimate({
      origin: ORIGIN,
      destination: DEST,
      mode: 'car',
    })
    expect(result).toBeNull()
  })
})

describe('createRouteProvider and estimateRoute', () => {
  it('uses the manual provider when live routes are off', () => {
    process.env.ENABLE_GOOGLE_ROUTES = 'false'
    process.env.GOOGLE_ROUTES_API_KEY = 'key'
    expect(createRouteProvider()).toBeInstanceOf(ManualRouteProvider)
  })

  it('falls back to manual miles when Google fails', async () => {
    process.env.ENABLE_GOOGLE_ROUTES = 'true'
    process.env.GOOGLE_ROUTES_API_KEY = 'key'
    const fetchImpl = vi.fn(async () => new Response('err', { status: 500 }))
    const result = await estimateRoute(
      {
        origin: ORIGIN,
        destination: DEST,
        returnMiles: 40,
        mode: 'car',
      },
      fetchImpl
    )
    expect(result?.source).toBe('manual')
    expect(result?.roundTrip).toBe(true)
  })
})
