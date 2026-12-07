import type { LatLng } from '@/lib/costing/distance'
import { lookupUkPostcode } from '@/lib/postcodes'

export interface Origin extends LatLng {
  label: string
}

/** Large UK towns. Used first, so a starting point works even if the lookup service is down. */
const TOWNS: Record<string, [number, number]> = {
  london: [51.5072, -0.1276],
  manchester: [53.4808, -2.2426],
  birmingham: [52.4862, -1.8904],
  bristol: [51.4545, -2.5879],
  southampton: [50.9097, -1.4044],
  eastleigh: [50.9697, -1.3504],
  winchester: [51.0632, -1.308],
  portsmouth: [50.8198, -1.088],
  bournemouth: [50.7192, -1.8808],
  brighton: [50.8225, -0.1372],
  oxford: [51.752, -1.2577],
  cambridge: [52.2053, 0.1218],
  norwich: [52.6309, 1.2974],
  leeds: [53.8008, -1.5491],
  sheffield: [53.3811, -1.4701],
  liverpool: [53.4084, -2.9916],
  newcastle: [54.9783, -1.6178],
  nottingham: [52.9548, -1.1581],
  leicester: [52.6369, -1.1398],
  cardiff: [51.4816, -3.1791],
  swansea: [51.6214, -3.9436],
  glasgow: [55.8642, -4.2518],
  edinburgh: [55.9533, -3.1883],
  exeter: [50.7184, -3.5339],
  plymouth: [50.3755, -4.1427],
  reading: [51.4543, -0.9781],
  york: [53.959, -1.0815],
}

const POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i
const OUTCODE = /^[A-Z]{1,2}\d[A-Z\d]?$/i

async function fetchJson(url: string): Promise<unknown | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4000)
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

function tidyPostcode(raw: string): string {
  const compact = raw.replace(/\s+/g, '').toUpperCase()
  return `${compact.slice(0, -3)} ${compact.slice(-3)}`
}

/**
 * Turn "SO50 5AA", "SO50" or "Eastleigh" into a point.
 * Uses the free Postcodes.io service. Returns null when nothing matches.
 */
export async function locateOrigin(input: string): Promise<Origin | null> {
  const q = input.trim().replace(/\s+/g, ' ')
  if (q.length < 2 || q.length > 60) return null

  if (POSTCODE.test(q)) {
    const point = await lookupUkPostcode(q)
    return point ? { lat: point.latitude, lng: point.longitude, label: tidyPostcode(q) } : null
  }

  const town = TOWNS[q.toLowerCase()]
  if (town) {
    return { lat: town[0], lng: town[1], label: q.replace(/\b\w/g, (c) => c.toUpperCase()) }
  }

  if (OUTCODE.test(q)) {
    const body = (await fetchJson(`https://api.postcodes.io/outcodes/${encodeURIComponent(q.toUpperCase())}`)) as {
      result?: { latitude?: number; longitude?: number; outcode?: string }
    } | null
    const lat = body?.result?.latitude
    const lng = body?.result?.longitude
    if (typeof lat === 'number' && typeof lng === 'number') {
      return { lat, lng, label: q.toUpperCase() }
    }
  }

  const places = (await fetchJson(
    `https://api.postcodes.io/places?q=${encodeURIComponent(q)}&limit=6`
  )) as {
    result?: Array<{ name_1?: string; local_type?: string; county_unitary?: string; latitude?: number; longitude?: number }>
  } | null
  const list = places?.result ?? []
  const rank = (type?: string) => (type === 'City' ? 0 : type === 'Town' ? 1 : type === 'Village' ? 2 : 3)
  const best = [...list]
    .filter((p) => typeof p.latitude === 'number' && typeof p.longitude === 'number')
    .sort((a, b) => rank(a.local_type) - rank(b.local_type))[0]
  if (!best) return null
  return {
    lat: best.latitude as number,
    lng: best.longitude as number,
    label: [best.name_1, best.county_unitary].filter(Boolean).join(', '),
  }
}
