import { describe, expect, it } from 'vitest'
import { buildGoogleMapsRouteUrl, GOOGLE_MAPS_STOP_LIMIT_NOTE, isGoogleMapsRouteCapped } from '@/lib/google-maps-route'

function place(latitude: number | null, longitude: number | null) {
  return { latitude, longitude }
}

describe('buildGoogleMapsRouteUrl', () => {
  it('returns null when no places have coordinates', () => {
    expect(buildGoogleMapsRouteUrl([])).toBeNull()
    expect(
      buildGoogleMapsRouteUrl([
        place(null, null),
        place(50.1, null),
        place(Number.NaN, -5.1),
      ])
    ).toBeNull()
  })

  it('returns a search URL for a single mapped place', () => {
    const result = buildGoogleMapsRouteUrl([place(50.266, -5.052)])
    expect(result).toEqual({
      url: 'https://www.google.com/maps/search/?api=1&query=50.266,-5.052',
      totalMapped: 1,
      includedCount: 1,
    })
  })

  it('builds a directions URL for two mapped places without waypoints', () => {
    const result = buildGoogleMapsRouteUrl([
      place(50.266, -5.052),
      place(50.415, -5.075),
    ])
    expect(result).toEqual({
      url: 'https://www.google.com/maps/dir/?api=1&origin=50.266,-5.052&destination=50.415,-5.075',
      totalMapped: 2,
      includedCount: 2,
    })
    expect(result?.url.includes('waypoints')).toBe(false)
  })

  it('adds pipe-separated waypoints for five mapped places', () => {
    const result = buildGoogleMapsRouteUrl([
      place(50.1, -5.1),
      place(50.2, -5.2),
      place(50.3, -5.3),
      place(50.4, -5.4),
      place(50.5, -5.5),
    ])
    expect(result?.url).toBe(
      'https://www.google.com/maps/dir/?api=1&origin=50.1,-5.1&destination=50.5,-5.5&waypoints=50.2,-5.2|50.3,-5.3|50.4,-5.4'
    )
    expect(result?.totalMapped).toBe(5)
    expect(result?.includedCount).toBe(5)
  })

  it('caps the route at the first 10 mapped stops', () => {
    const places = Array.from({ length: 12 }, (_, i) =>
      place(50 + i * 0.1, -5 - i * 0.1)
    )
    const result = buildGoogleMapsRouteUrl(places)
    expect(result?.totalMapped).toBe(12)
    expect(result?.includedCount).toBe(10)
    expect(result?.url).toContain('origin=50,-5')
    expect(result?.url).toContain(`destination=${50 + 9 * 0.1},${-5 - 9 * 0.1}`)
    expect(result?.url).toContain(
      `waypoints=${[1, 2, 3, 4, 5, 6, 7, 8]
        .map((i) => `${50 + i * 0.1},${-5 - i * 0.1}`)
        .join('|')}`
    )
    expect(result?.url).not.toContain(`${50 + 10 * 0.1}`)
  })

  it('skips unmapped and invalid coordinates while keeping board order', () => {
    const result = buildGoogleMapsRouteUrl([
      place(null, null),
      place(50.1, -5.1),
      place(Number.NaN, -5.2),
      place(50.3, -5.3),
    ])
    expect(result).toEqual({
      url: 'https://www.google.com/maps/dir/?api=1&origin=50.1,-5.1&destination=50.3,-5.3',
      totalMapped: 2,
      includedCount: 2,
    })
  })

  it('knows when the link is capped at ten stops', () => {
    const stops = (n: number) => Array.from({ length: n }, (_, i) => ({ latitude: 50 + i / 10, longitude: -2 }))
    expect(isGoogleMapsRouteCapped(buildGoogleMapsRouteUrl(stops(10))!)).toBe(false)
    expect(isGoogleMapsRouteCapped(buildGoogleMapsRouteUrl(stops(11))!)).toBe(true)
    expect(GOOGLE_MAPS_STOP_LIMIT_NOTE).toBe('Opens the first 10 stops')
  })
})
