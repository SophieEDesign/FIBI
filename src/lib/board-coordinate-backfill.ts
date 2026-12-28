/** Checks for the board coordinate backfill script. */
import { straightLineMiles } from '@/lib/costing/distance'

export type GeocodeResult = {
  latitude: number
  longitude: number
  formatted_address: string
  city: string | null
  country: string | null
}

export type LocationContext = {
  city: string | null
  country: string | null
}

const MAX_MILES_FROM_CITY = 40

const COUNTRY_ALIASES: Record<string, string> = {
  uk: 'united kingdom',
  gb: 'united kingdom',
  'great britain': 'united kingdom',
  britain: 'united kingdom',
  england: 'united kingdom',
  scotland: 'united kingdom',
  wales: 'united kingdom',
  'northern ireland': 'united kingdom',
  usa: 'united states',
  us: 'united states',
  'united states of america': 'united states',
  holland: 'netherlands',
  'the netherlands': 'netherlands',
  'czech republic': 'czechia',
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

export function normalisePlace(value: string | null | undefined): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function normaliseCountry(value: string | null | undefined): string {
  const raw = (value || '').trim()
  let key = normalisePlace(raw)
  if (/^[a-z]{2}$/.test(key) && !COUNTRY_ALIASES[key]) {
    try {
      key = normalisePlace(regionNames.of(key.toUpperCase()) || raw)
    } catch {
      // Keep the raw value.
    }
  }
  return COUNTRY_ALIASES[key] || key
}

function contains(haystack: string, needle: string): boolean {
  return Boolean(needle) && ` ${haystack} `.includes(` ${needle} `)
}

/** Prefer the item's own location, falling back to its linked experience. */
export function locationContext(
  item: { location_city?: string | null; location_country?: string | null },
  experience?: {
    city?: string | null
    region?: string | null
    country?: string | null
    country_code?: string | null
  } | null
): LocationContext {
  const clean = (value: string | null | undefined) => value?.trim() || null
  const country = clean(item.location_country) || clean(experience?.country) || clean(experience?.country_code)
  let city = clean(item.location_city) || clean(experience?.city) || clean(experience?.region)
  if (city && country && normaliseCountry(city) === normaliseCountry(country)) city = null
  return { city, country }
}

export function isLondonFallback(item: { latitude: number | null; longitude: number | null }): boolean {
  return Number(item.latitude) === 51.5074 && Number(item.longitude) === -0.1278
}

/**
 * Returns a reason when a geocode result looks wrong for the item, or null when it fits.
 * `locateCity` is only called when the city name is missing from the result's address.
 */
export async function geocodeMismatch(
  context: LocationContext,
  result: GeocodeResult,
  locateCity: (context: LocationContext) => Promise<GeocodeResult | null>
): Promise<string | null> {
  if (!context.city && !context.country) return 'no city or country to check against'

  const address = normalisePlace(result.formatted_address)

  if (context.country) {
    const expected = normaliseCountry(context.country)
    const actual = normaliseCountry(result.country)
    if (actual !== expected && !contains(address, expected)) {
      return `country is ${result.country || 'unknown'}, expected ${context.country}`
    }
  }

  if (context.city) {
    const parts = context.city
      .split(/[,/&]| and /i)
      .map(normalisePlace)
      .filter((part) => part && normaliseCountry(part) !== normaliseCountry(context.country))
    if (parts.length === 0) return null
    const resultCity = normalisePlace(result.city)
    if (parts.some((part) => part === resultCity || contains(address, part))) return null

    const anchor = await locateCity(context)
    if (!anchor) return `could not check against ${context.city}`
    const miles = straightLineMiles(
      { lat: anchor.latitude, lng: anchor.longitude },
      { lat: result.latitude, lng: result.longitude }
    )
    if (miles > MAX_MILES_FROM_CITY) {
      return `${Math.round(miles)} miles from ${context.city}`
    }
  }

  return null
}
