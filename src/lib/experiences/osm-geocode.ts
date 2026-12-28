/**
 * OpenStreetMap (Nominatim) lookup for catalogue experiences.
 * Matches are limited to the experience's country and checked against its town or region.
 */
import { straightLineMiles } from '../costing/distance'

export type OsmPlaceInput = {
  name: string
  venue_name?: string | null
  city?: string | null
  region?: string | null
  country_code?: string | null
  category?: string | null
}

export type OsmBounds = { south: number; north: number; west: number; east: number }

export type OsmHit = {
  latitude: number
  longitude: number
  label: string
  bounds?: OsmBounds
  /** Nominatim class, such as `place`, `boundary` or `highway`. */
  kind?: string
}

export type OsmMatch = {
  latitude: number
  longitude: number
  label: string
  /** `place` is the venue itself. `area` is the town or region centre. */
  precision: 'place' | 'area'
}

export type OsmSearch = (query: string, countryCode?: string | null) => Promise<OsmHit[]>

const TOWN_MARGIN_MILES = 12
const REGION_MARGIN_MILES = 10

function clean(value: string | null | undefined): string {
  return (value || '')
    .replace(/\s+(area|region)$/i, '')
    .split(/\s+(?:and|&)\s+/i)[0]
    .trim()
}

function join(...parts: string[]): string {
  return parts.filter((part, i) => part && parts.indexOf(part) === i).join(', ')
}

/** Distance from a hit to the edge of an area, or to its centre when it has no bounds. */
function milesOutside(hit: OsmHit, area: OsmHit): number {
  const b = area.bounds || {
    south: area.latitude,
    north: area.latitude,
    west: area.longitude,
    east: area.longitude,
  }
  const nearest = {
    lat: Math.min(Math.max(hit.latitude, b.south), b.north),
    lng: Math.min(Math.max(hit.longitude, b.west), b.east),
  }
  return straightLineMiles({ lat: hit.latitude, lng: hit.longitude }, nearest)
}

const GENERIC_WORDS = new Set([
  'the', 'and', 'of', 'at', 'de', 'del', 'la', 'festival', 'museum', 'park', 'country',
  'gardens', 'garden', 'castle', 'house', 'village', 'show', 'market', 'carnival', 'fair',
])

function words(value: string): string[] {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !GENERIC_WORDS.has(word))
}

/** The matched feature's own name should share a distinctive word with the experience. */
function nameMatches(name: string, hit: OsmHit, town: string): boolean {
  const townWords = new Set(words(town))
  const wanted = words(name).filter((word) => !townWords.has(word))
  if (wanted.length === 0) return true
  const found = words(hit.label.split(',')[0])
  return wanted.some((word) =>
    found.some((other) => other.startsWith(word.slice(0, 5)) || word.startsWith(other.slice(0, 5)))
  )
}

/** Prefer settlements over streets that happen to share the town's name. */
function settlements(hits: OsmHit[]): OsmHit[] {
  const places = hits.filter((hit) => hit.kind === 'place' || hit.kind === 'boundary')
  return places.length > 0 ? places : hits.filter((hit) => hit.kind !== 'highway')
}

function toMatch(hit: OsmHit, precision: OsmMatch['precision']): OsmMatch {
  return { latitude: hit.latitude, longitude: hit.longitude, label: hit.label, precision }
}

export async function locateExperienceWithOsm(
  input: OsmPlaceInput,
  search: OsmSearch
): Promise<OsmMatch | null> {
  const country = input.country_code?.trim().toLowerCase() || null
  const town = clean(input.city)
  const region = clean(input.region)
  const name = (input.venue_name || input.name).trim()

  const regionHit = region ? settlements(await search(region, country))[0] : undefined
  const inRegion = (hit: OsmHit) => !regionHit || milesOutside(hit, regionHit) <= REGION_MARGIN_MILES

  // Several towns can share a name, so keep every candidate inside the region.
  let towns: OsmHit[] = []
  if (town) {
    const direct = settlements(await search(town, country)).filter(inRegion)
    const scoped =
      region && town !== region
        ? settlements(await search(join(town, region), country)).filter(inRegion)
        : []
    towns = settlements([...direct, ...scoped])
  }

  const nearAnchor = (hit: OsmHit) => {
    if (towns.length > 0) return towns.some((t) => milesOutside(hit, t) <= TOWN_MARGIN_MILES)
    return regionHit ? inRegion(hit) : Boolean(country)
  }

  // Events rarely have their own map entry, so use the town unless a venue is named.
  const isEvent = !input.venue_name && /festival|event/i.test(input.category || '')
  if (!isEvent) {
    const queries = [join(name, town), name].filter(
      (query, i, all) => query && all.indexOf(query) === i
    )
    for (const query of queries) {
      const hit = (await search(query, country)).find(
        (candidate) =>
          candidate.kind !== 'highway' && nearAnchor(candidate) && nameMatches(name, candidate, town)
      )
      if (hit) return toMatch(hit, 'place')
    }
  }

  const anchor = towns[0] || regionHit
  return anchor ? toMatch(anchor, 'area') : null
}

/** Rate-limited, cached Nominatim client. Nominatim allows one request per second. */
export function createNominatimSearch(): OsmSearch {
  const cache = new Map<string, OsmHit[]>()
  let last = 0

  return async (query, countryCode) => {
    const key = `${countryCode || ''}|${query.toLowerCase()}`
    const cached = cache.get(key)
    if (cached) return cached

    const wait = 1100 - (Date.now() - last)
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
    last = Date.now()

    const params = new URLSearchParams({ format: 'json', limit: '5', q: query })
    if (countryCode) params.set('countrycodes', countryCode)
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'FIBI/1.0 (https://fibi.world; coordinate backfill)',
      },
    })
    if (!response.ok) throw new Error(`Nominatim returned ${response.status}`)

    const rows = (await response.json()) as Array<{
      lat: string
      lon: string
      display_name: string
      boundingbox?: [string, string, string, string]
      class?: string
    }>
    const hits = rows
      .map((row) => {
        const [south, north, west, east] = (row.boundingbox || []).map(Number)
        return {
          latitude: Number(row.lat),
          longitude: Number(row.lon),
          label: row.display_name,
          kind: row.class,
          bounds: row.boundingbox ? { south, north, west, east } : undefined,
        }
      })
      .filter((hit) => Number.isFinite(hit.latitude) && Number.isFinite(hit.longitude))
    cache.set(key, hits)
    return hits
  }
}
