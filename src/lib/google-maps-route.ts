export type GoogleMapsRoutePlace = {
  latitude: number | null
  longitude: number | null
}

export type GoogleMapsRouteResult = {
  url: string
  totalMapped: number
  includedCount: number
}

const MAX_STOPS = 10

function toCoord(value: number | null): number | null {
  if (value == null) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function coordPair(place: GoogleMapsRoutePlace): string | null {
  const lat = toCoord(place.latitude)
  const lng = toCoord(place.longitude)
  if (lat == null || lng == null) return null
  return `${lat},${lng}`
}

/**
 * Free Google Maps URL for a board's mapped stops, in list order.
 * Returns null when no place has usable coordinates.
 */
export function buildGoogleMapsRouteUrl(
  places: GoogleMapsRoutePlace[]
): GoogleMapsRouteResult | null {
  const mapped = places
    .map(coordPair)
    .filter((coord): coord is string => coord != null)

  if (mapped.length === 0) return null

  const included = mapped.slice(0, MAX_STOPS)
  const totalMapped = mapped.length
  const includedCount = included.length

  if (includedCount === 1) {
    return {
      url: `https://www.google.com/maps/search/?api=1&query=${included[0]}`,
      totalMapped,
      includedCount,
    }
  }

  const origin = included[0]
  const destination = included[includedCount - 1]
  const middle = included.slice(1, -1)
  let url = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}`
  if (middle.length > 0) {
    url += `&waypoints=${middle.join('|')}`
  }

  return { url, totalMapped, includedCount }
}

export const GOOGLE_MAPS_STOP_LIMIT_NOTE = `Opens the first ${MAX_STOPS} stops`

export function isGoogleMapsRouteCapped(route: GoogleMapsRouteResult): boolean {
  return route.includedCount < route.totalMapped
}
