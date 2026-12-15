/**
 * Server-side Places text search for catalogue import.
 * Same Google API as /api/places; no relative fetch.
 */

export type ServerGeocodedPlace = {
  place_name: string
  place_id: string
  latitude: number
  longitude: number
  formatted_address: string
  city: string | null
  country: string | null
}

function extractCityCountry(result: {
  address_components?: Array<{ long_name: string; types: string[] }>
  formatted_address?: string
}): { city: string | null; country: string | null } {
  let city: string | null = null
  let country: string | null = null

  if (result.address_components?.length) {
    for (const component of result.address_components) {
      if (
        !city &&
        (component.types.includes('locality') ||
          component.types.includes('postal_town') ||
          component.types.includes('administrative_area_level_1'))
      ) {
        city = component.long_name
      }
      if (!country && component.types.includes('country')) {
        country = component.long_name
      }
    }
  }

  if ((!city || !country) && result.formatted_address) {
    const parts = result.formatted_address
      .split(',')
      .map((p: string) => p.trim())
      .filter(Boolean)
    if (parts.length >= 2) {
      if (!country) country = parts[parts.length - 1].replace(/\d+/g, '').trim() || parts[parts.length - 1]
      if (!city) city = parts[parts.length - 2].replace(/\d+/g, '').trim() || parts[parts.length - 2]
    } else if (parts.length === 1 && !city) {
      city = parts[0]
    }
  }

  return { city, country }
}

export async function serverGeocodePlaceQuery(
  query: string,
  hints?: { city?: string | null; country?: string | null }
): Promise<ServerGeocodedPlace | null> {
  const trimmed = query.trim()
  if (!trimmed) return null

  const apiKey = process.env.GOOGLE_PLACES_API_KEY
  if (!apiKey) return null

  try {
    const response = await fetch(
      `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(trimmed)}&key=${apiKey}`,
      { cache: 'no-store' }
    )
    if (!response.ok) return null
    const data = await response.json()
    const place = data.results?.[0]
    if (!place?.geometry?.location) return null

    const lat = place.geometry.location.lat
    const lng = place.geometry.location.lng
    if (typeof lat !== 'number' || typeof lng !== 'number') return null

    const extracted = extractCityCountry(place)
    return {
      place_name: place.name || trimmed,
      place_id: place.place_id,
      latitude: lat,
      longitude: lng,
      formatted_address: place.formatted_address || '',
      city: hints?.city || extracted.city,
      country: hints?.country || extracted.country,
    }
  } catch {
    return null
  }
}
