/**
 * Ops: fill missing map coordinates on places in published boards.
 *
 * Dry run (changes nothing):
 *   npx tsx --env-file=.env.local scripts/backfill-board-coordinates.ts
 *   npx tsx --env-file=.env.local scripts/backfill-board-coordinates.ts --slug=cornwall-escapes
 * Write the changes:
 *   npx tsx --env-file=.env.local scripts/backfill-board-coordinates.ts --apply
 *
 * Existing coordinates are never overwritten. Results that look wrong are flagged and skipped.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  geocodeMismatch,
  isLondonFallback,
  locationContext,
  type LocationContext,
} from '../src/lib/board-coordinate-backfill'
import { hasFiniteCoords } from '../src/lib/board-place-coords'
import { serverGeocodePlaceQuery, type ServerGeocodedPlace } from '../src/lib/experiences/server-geocode'
import { buildLocationSearchQuery } from '../src/lib/geocode-place'
import { deriveLocationStatus } from '../src/lib/location-status'

const PLACES_DELAY_MS = 250
const PAGE_SIZE = 1000

type Board = { id: string; name: string; public_slug: string }

type Item = {
  id: string
  title: string | null
  place_name: string | null
  place_id: string | null
  location_city: string | null
  location_country: string | null
  latitude: number | null
  longitude: number | null
  formatted_address: string | null
  experience_id: string | null
}

type Experience = {
  id: string
  latitude: number | null
  longitude: number | null
  google_place_id: string | null
  city: string | null
  region: string | null
  country: string | null
  country_code: string | null
}

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const slugArg = args.find((arg) => arg.startsWith('--slug='))
const slug = slugArg ? slugArg.slice('--slug='.length).trim() : null

const geocodeCache = new Map<string, ServerGeocodedPlace | null>()
let placesCalls = 0
let placesHits = 0

async function geocode(query: string): Promise<ServerGeocodedPlace | null> {
  const key = query.toLowerCase()
  if (geocodeCache.has(key)) return geocodeCache.get(key) ?? null
  if (placesCalls > 0) await new Promise((resolve) => setTimeout(resolve, PLACES_DELAY_MS))
  placesCalls++
  // No hints: they would replace the city and country Google returned.
  const result = await serverGeocodePlaceQuery(query)
  if (result) placesHits++
  geocodeCache.set(key, result)
  return result
}

async function locateCity(context: LocationContext) {
  const query = buildLocationSearchQuery({ city: context.city, country: context.country })
  return query ? geocode(query) : null
}

async function loadBoards(admin: SupabaseClient): Promise<Board[]> {
  const boards: Board[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = admin
      .from('itineraries')
      .select('id, name, public_slug')
      .not('published_at', 'is', null)
      .not('public_slug', 'is', null)
      .order('public_slug')
      .range(from, from + PAGE_SIZE - 1)
    if (slug) query = query.eq('public_slug', slug)
    const { data, error } = await query
    if (error) throw error
    boards.push(...((data || []) as Board[]))
    if (!data || data.length < PAGE_SIZE) return boards
  }
}

async function loadItems(admin: SupabaseClient, boardId: string): Promise<Item[]> {
  const items: Item[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from('saved_items')
      .select(
        'id, title, place_name, place_id, location_city, location_country, latitude, longitude, formatted_address, experience_id'
      )
      .eq('itinerary_id', boardId)
      .order('trip_position', { ascending: true, nullsFirst: false })
      .order('id')
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    items.push(...((data || []) as Item[]))
    if (!data || data.length < PAGE_SIZE) return items
  }
}

async function loadExperiences(admin: SupabaseClient, items: Item[]): Promise<Map<string, Experience>> {
  const ids = [...new Set(items.map((item) => item.experience_id).filter((id): id is string => Boolean(id)))]
  const byId = new Map<string, Experience>()
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await admin
      .from('experiences')
      .select('id, latitude, longitude, google_place_id, city, region, country, country_code')
      .in('id', ids.slice(i, i + 100))
    if (error) throw error
    for (const row of (data || []) as Experience[]) byId.set(row.id, row)
  }
  return byId
}

async function write(admin: SupabaseClient, item: Item, patch: Record<string, unknown>): Promise<boolean> {
  if (!apply) return true
  const { data, error } = await admin
    .from('saved_items')
    .update(patch)
    .eq('id', item.id)
    .is('latitude', null)
    .is('longitude', null)
    .select('id')
  if (error) throw error
  return (data?.length || 0) > 0
}

async function processBoard(admin: SupabaseClient, board: Board) {
  const items = await loadItems(admin, board.id)
  const experiences = await loadExperiences(admin, items)
  const summary = {
    board: board.public_slug,
    total: items.length,
    alreadyMapped: 0,
    copiedFromExperience: 0,
    geocoded: 0,
    unresolved: [] as string[],
    flagged: [] as string[],
    londonFallback: [] as string[],
  }

  console.log(`\n== ${board.name} (${board.public_slug})`)

  for (const item of items) {
    const title = item.title || item.place_name || item.id
    const experience = item.experience_id ? experiences.get(item.experience_id) : undefined

    if (hasFiniteCoords(item)) {
      summary.alreadyMapped++
      if (isLondonFallback(item) && !(experience && isLondonFallback(experience))) {
        summary.londonFallback.push(title)
      }
      continue
    }
    if (item.latitude != null || item.longitude != null) {
      summary.flagged.push(`${title}: only one coordinate is set`)
      continue
    }

    if (experience && hasFiniteCoords(experience)) {
      const patch: Record<string, unknown> = {
        latitude: Number(experience.latitude),
        longitude: Number(experience.longitude),
      }
      if (!item.place_id && experience.google_place_id) patch.place_id = experience.google_place_id
      patch.location_status = deriveLocationStatus({ ...item, ...patch })
      console.log(`  copy     ${title} -> ${patch.latitude}, ${patch.longitude}`)
      if (await write(admin, item, patch)) summary.copiedFromExperience++
      continue
    }

    const context = locationContext(item, experience)
    if (!context.city && !context.country) {
      summary.flagged.push(`${title}: no city or country to check against`)
      continue
    }

    const query = buildLocationSearchQuery({
      placeName: item.place_name || item.title,
      city: context.city,
      country: context.country,
    })
    const result = query ? await geocode(query) : null
    if (!result) {
      summary.unresolved.push(title)
      console.log(`  miss     ${title}`)
      continue
    }

    const mismatch = await geocodeMismatch(context, result, locateCity)
    if (mismatch) {
      summary.flagged.push(`${title}: ${mismatch} (${result.formatted_address})`)
      console.log(`  flag     ${title} -> ${result.formatted_address} (${mismatch})`)
      continue
    }

    const patch = {
      place_id: result.place_id,
      latitude: result.latitude,
      longitude: result.longitude,
      formatted_address: result.formatted_address || item.formatted_address,
    }
    console.log(`  geocode  ${title} -> ${result.formatted_address} (${result.latitude}, ${result.longitude})`)
    const written = await write(admin, item, {
      ...patch,
      location_status: deriveLocationStatus({ ...item, ...patch }),
    })
    if (written) summary.geocoded++
  }

  console.log(JSON.stringify(summary, null, 2))
  return summary
}

async function main() {
  const unknown = args.filter((arg) => arg !== '--apply' && !arg.startsWith('--slug='))
  if (unknown.length > 0 || (slugArg && !slug)) {
    throw new Error('Usage: backfill-board-coordinates.ts [--slug=<board-slug>] [--apply]')
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  }
  if (!process.env.GOOGLE_PLACES_API_KEY) {
    throw new Error('Missing GOOGLE_PLACES_API_KEY')
  }

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const boards = await loadBoards(admin)
  if (boards.length === 0) {
    console.log(slug ? `No published board found for ${slug}.` : 'No published boards found.')
    return
  }

  console.log(apply ? 'Applying changes.' : 'Dry run. Nothing will be written. Add --apply to save.')

  const totals = { copied: 0, geocoded: 0, unresolved: 0, flagged: 0 }
  for (const board of boards) {
    const summary = await processBoard(admin, board)
    totals.copied += summary.copiedFromExperience
    totals.geocoded += summary.geocoded
    totals.unresolved += summary.unresolved.length
    totals.flagged += summary.flagged.length
  }

  console.log(`\n${apply ? 'Applied' : 'Would apply'} across ${boards.length} board(s):`, JSON.stringify(totals))
  console.log(`Google Places lookups: ${placesCalls}`)
  if (placesCalls > 0 && placesHits === 0) {
    console.warn(
      'Every Google Places lookup failed. Check that GOOGLE_PLACES_API_KEY is a server key without website restrictions.'
    )
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
