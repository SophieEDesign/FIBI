/**
 * Ops: seed the opt-in creator starter boards.
 *
 * Dry run (changes nothing):
 *   npm run seed:creator-boards
 *   npm run seed:creator-boards -- --dry-run --owner-email you@example.com
 * Write the changes:
 *   npm run seed:creator-boards -- --apply
 *   npm run seed:creator-boards -- --apply --list-in-directory
 *
 * Safe to re-run. Boards are matched by public_slug and places by name.
 * Existing coordinates are never overwritten. Boards already claimed by a creator are left alone.
 * Loads .env.local when present; variables already set in the shell win.
 */
import { existsSync, readFileSync } from 'fs'
import path from 'path'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { geocodeMismatch, locationContext, type LocationContext } from '../src/lib/board-coordinate-backfill'
import { BOARD_PHOTO_CREDITS, isSeededBoardImage } from '../src/lib/board-photo-credits'
import { hasFiniteCoords } from '../src/lib/board-place-coords'
import { planBoardRoute } from '../src/lib/board-route'
import { serverGeocodePlaceQuery, type ServerGeocodedPlace } from '../src/lib/experiences/server-geocode'
import { buildLocationSearchQuery } from '../src/lib/geocode-place'
import { deriveLocationStatus } from '../src/lib/location-status'
import type { BoardDirectoryStatus, Category } from '../src/types/database'

const PLACES_DELAY_MS = 250
const PAGE_SIZE = 1000
const CREDIT_LABEL = 'Curated by FIBI'
const SITE_URL = 'https://www.fibi.world'
const OUTREACH_QUERY = 'utm_source=creator&utm_medium=outreach&utm_campaign=batch1'
const USAGE =
  'Usage: seed-creator-starter-boards.ts [--dry-run | --apply] [--owner-email <email>] [--list-in-directory]'

/** Maps the brief's category wording onto FIBI's saved_items categories. */
const CATEGORY_MAP = {
  'Walk / Outdoors': 'Nature',
  'Viewpoint / Outdoors': 'Nature',
  'Viewpoint / Walk': 'Nature',
  'Beach / Outdoors': 'Beach',
  'Culture / Food': 'City',
  'Coffee / Café': 'Food',
  'Food / Restaurant': 'Food',
  'Food / Brunch': 'Food',
  'Bakery / Café': 'Food',
  'Bakery / Brunch': 'Food',
  'Bakery / Food': 'Food',
  'Dessert / Food': 'Food',
  'Pub / Food': 'Food',
} as const satisfies Record<string, Category>

type PlaceSeed = {
  name: string
  city: string
  country: string
  category: keyof typeof CATEGORY_MAP
  description: string
  /** Extra detail for the Google lookup only, to pick the right branch. Never stored. */
  near?: string
}

type BoardSeed = {
  slug: string
  name: string
  description: string
  places: PlaceSeed[]
}

function place(
  name: string,
  city: string,
  country: string,
  category: PlaceSeed['category'],
  description: string,
  near?: string
): PlaceSeed {
  return { name, city, country, category, description, near }
}

const UK = 'United Kingdom'
const ST_AGNES = 'St Agnes, Cornwall'

const BOARDS: BoardSeed[] = [
  {
    slug: '48-hours-away-city-breaks',
    name: '48 hours away: weekend city breaks',
    description:
      'Two separate 48-hour ideas. Edinburgh: Dean Village, coffee on Cockburn Street, and sunset from Calton Hill. Lisbon: LX Factory, a quiet miradouro, and Time Out Market.',
    places: [
      place('Dean Village', 'Edinburgh', UK, 'Walk / Outdoors', 'Quiet riverside cottages and stone bridges five minutes from the city centre.'),
      place('The Milkman', 'Edinburgh', UK, 'Coffee / Café', 'Tiny Cockburn Street specialty coffee bar with window seats and pastries.', 'Cockburn Street'),
      place('Calton Hill', 'Edinburgh', UK, 'Viewpoint / Outdoors', "Short climb for wide sunset views over Edinburgh's skyline and the Firth of Forth."),
      place('LX Factory', 'Lisbon', 'Portugal', 'Culture / Food', 'Independent bookshops, cafés, and street art inside a converted industrial mill.'),
      place('Miradouro da Senhora do Monte', 'Lisbon', 'Portugal', 'Viewpoint / Outdoors', 'Calmest panoramic sunset viewpoint looking out over central Lisbon and the river.'),
      place('Time Out Market Lisboa', 'Lisbon', 'Portugal', 'Food / Restaurant', 'Easy lunch stop under one roof when you want to sample local kitchens.'),
    ],
  },
  {
    slug: 'london-neighbourhood-coffee-gems',
    name: 'London neighbourhood coffee gems',
    description:
      'Independent specialty coffee shops across London neighbourhoods, pinned on one map for slow weekend mornings.',
    places: [
      place('Prufrock Coffee', 'London', UK, 'Coffee / Café', 'Leather Lane specialty coffee institution known for filter pours and brunch.', 'Leather Lane'),
      place('Monmouth Coffee Company', 'London', UK, 'Coffee / Café', 'Borough Market classic for single-origin filter coffee and flat whites.', 'Borough Market'),
      place('WatchHouse Bermondsey', 'London', UK, 'Coffee / Café', 'Neighbourhood roastery set inside a converted 19th-century watch house on Bermondsey Street.', 'Bermondsey Street'),
      place('Rosslyn Coffee Queen Victoria Street', 'London', UK, 'Coffee / Café', 'Standout City espresso bar serving rotating UK and European roasters.'),
      place('Ozone Coffee Roasters', 'London', UK, 'Coffee / Café', 'Leonard Street roastery and all-day café in Shoreditch.', 'Leonard Street'),
      place('Kaffeine', 'London', UK, 'Coffee / Café', 'Aussie and New Zealand-style espresso bar on Great Titchfield Street in Fitzrovia.', 'Great Titchfield Street'),
    ],
  },
  {
    slug: 'london-hidden-gems-brunch-dessert',
    name: 'London hidden gems for brunch and dessert',
    description:
      'Canalside brunch, Borough Market doughnuts, small-batch gelato, and ice cream worth crossing London for.',
    places: [
      place('Towpath', 'London', UK, 'Food / Brunch', "Seasonal canalside plates and coffee right on Regent's Canal in De Beauvoir.", 'Cafe, De Beauvoir Crescent'),
      place('Pavilion Bakery Victoria Park', 'London', UK, 'Bakery / Brunch', 'Lakeside sourdough, cardamom buns, and relaxed weekend brunch in Victoria Park.'),
      place('Milk', 'London', UK, 'Food / Brunch', 'Cult South London neighbourhood brunch spot on Bedford Hill in Balham.', 'Bedford Hill, Balham'),
      place('Bread Ahead', 'London', UK, 'Dessert / Food', 'Borough Market bakery for doughnuts, bread, and a sweet stop after the stalls.', 'Borough Market'),
      place('Gelupo', 'London', UK, 'Dessert / Food', 'Small-batch Italian gelato and sorbets on Archer Street in Soho.', 'Archer Street'),
      place('Udderlicious', 'London', UK, 'Dessert / Food', 'Small ice cream shop on Earlham Street in Covent Garden.', 'Earlham Street'),
    ],
  },
  {
    slug: 'london-bakeries-brunch',
    name: 'London bakeries and brunch worth saving',
    description:
      'Independent London bakeries, laminated pastries, and weekend brunch spots saved on one easy map.',
    places: [
      place('Jolene', 'London', UK, 'Bakery / Café', 'Bakery-led seasonal café on Essex Road, milling its own grain.', 'Essex Road'),
      place('Patisserie Lisboa', 'London', UK, 'Bakery / Café', 'Portuguese bakery and café on Golborne Road, known for custard tarts.', 'Golborne Road'),
      place('Toad Bakery', 'London', UK, 'Bakery / Café', 'Cult South London viennoiserie and sourdough on Peckham Road in Camberwell.', 'Peckham Road'),
      place('E5 Bakehouse', 'London', UK, 'Bakery / Brunch', 'Railway-arch sourdough bakery, coffee, and weekend brunch in Hackney.', 'Hackney'),
      place('Beigel Bake', 'London', UK, 'Bakery / Café', 'Brick Lane bakery for hot salt beef beigels, open through the night.', 'Brick Lane'),
      place('The Spence Bakery', 'London', UK, 'Bakery / Café', 'Neighbourhood bakery and café on Stoke Newington Church Street.', 'Stoke Newington Church Street'),
    ],
  },
  {
    slug: 'cornwall-weekend-st-agnes',
    name: 'A Cornwall weekend from St Agnes',
    description:
      'Coves, cliff walks, wood-fired pizza by the beach, and a proper village pub — an easy north-coast Cornwall weekend based around St Agnes.',
    places: [
      place('Trevaunance Cove', ST_AGNES, UK, 'Beach / Outdoors', 'Sheltered north-coast surf cove framed by dramatic slate cliffs.'),
      place('Wheal Coates', ST_AGNES, UK, 'Walk / Outdoors', 'Iconic National Trust cliffside engine house along the South West Coast Path.'),
      place('Schooners', ST_AGNES, UK, 'Food / Restaurant', 'Beachside wood-fired pizza and sunset drinks overlooking Trevaunance Cove.', 'Trevaunance Cove'),
      place('Chapel Porth Beach', ST_AGNES, UK, 'Beach / Outdoors', 'Dramatic National Trust cove known for low-tide caves and hedgehog ice creams.'),
      place('The Peterville Inn', ST_AGNES, UK, 'Pub / Food', 'Cosy St Agnes village pub for dinner or a post-walk Sunday roast.'),
      place('St Agnes Beacon', ST_AGNES, UK, 'Viewpoint / Walk', 'Short heather ridge walk with 360-degree views along the north Cornwall coast.'),
    ],
  },
]

type Options = { apply: boolean; ownerEmail: string | null; listInDirectory: boolean }

type ExistingBoard = {
  id: string
  user_id: string
  public_slug: string
  published_at: string | null
  public_credit_label: string | null
  public_credit_handle: string | null
  public_credit_approved: boolean
  start_date: string | null
  end_date: string | null
  cover_image_url: string | null
}

type ExistingItem = {
  id: string
  thumbnail_url: string | null
  title: string | null
  place_name: string | null
  place_id: string | null
  latitude: number | null
  longitude: number | null
  formatted_address: string | null
}

type Coords = {
  latitude: number
  longitude: number
  place_id: string | null
  formatted_address: string | null
}

type PlacePlan = {
  seed: PlaceSeed
  existing: ExistingItem | null
  fields: Record<string, unknown>
  coords: Coords | null
  image: string | null
}

type BoardPlan = {
  seed: BoardSeed
  existing: ExistingBoard | null
  skipReason: string | null
  metadata: Record<string, unknown>
  hero: string | null
  places: PlacePlan[]
  extras: ExistingItem[]
}

const IMAGES_DIR = path.resolve(process.cwd(), 'scripts/board-images')

function imageKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function requireImage(key: string): string {
  if (!existsSync(path.join(IMAGES_DIR, `${key}.jpg`))) throw new Error(`Missing scripts/board-images/${key}.jpg`)
  return key
}

/** A credited photo of the place when we have one, otherwise a small map of where it is. */
function placeImage(seed: PlaceSeed): string {
  const photo = `photos/${imageKey(seed.name)}`
  return requireImage(BOARD_PHOTO_CREDITS[photo] ? photo : `maps/${imageKey(seed.name)}`)
}

/** Fill empty thumbnails and replace our own images or Google Maps' generic link preview. Keep anything else. */
function canSetThumbnail(item: ExistingItem | null): boolean {
  if (!item?.thumbnail_url) return true
  return isSeededBoardImage(item.thumbnail_url) || item.thumbnail_url.endsWith(`/thumbs/${item.id}.png`)
}

async function uploadImage(admin: SupabaseClient, ownerId: string, key: string): Promise<string> {
  const filePath = `${ownerId}/board-images/${key}.jpg`
  const bytes = readFileSync(path.join(IMAGES_DIR, `${key}.jpg`))
  const bucket = admin.storage.from('screenshots')
  const { error } = await bucket.upload(filePath, bytes, {
    contentType: 'image/jpeg',
    cacheControl: '86400',
    upsert: true,
  })
  if (error) throw new Error(`Could not upload ${filePath}: ${error.message}`)
  return bucket.getPublicUrl(filePath).data.publicUrl
}

function loadLocalEnv() {
  const file = path.resolve(process.cwd(), '.env.local')
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!match) continue
    const [, key, raw] = match
    if (process.env[key] !== undefined) continue
    let value = raw.trim()
    const quote = value[0]
    if ((quote === '"' || quote === "'") && value.endsWith(quote) && value.length >= 2) {
      value = value.slice(1, -1)
      if (quote === '"') value = value.replace(/\\n/g, '\n')
    } else {
      value = value.replace(/\s+#.*$/, '')
    }
    process.env[key] = value
  }
}

function parseArgs(args: string[]): Options {
  let apply = false
  let dryRun = false
  let ownerEmail: string | null = null
  let listInDirectory = false

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--apply') apply = true
    else if (arg === '--dry-run') dryRun = true
    else if (arg === '--list-in-directory') listInDirectory = true
    else if (arg === '--owner-email' || arg.startsWith('--owner-email=')) {
      const value = (arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : args[++i] || '').trim()
      if (!value || value.startsWith('--') || !value.includes('@')) {
        throw new Error(`--owner-email needs an email address.\n${USAGE}`)
      }
      ownerEmail = value
    } else {
      throw new Error(`Unknown option ${arg}.\n${USAGE}`)
    }
  }

  if (apply && dryRun) throw new Error(`Pass either --dry-run or --apply, not both.\n${USAGE}`)
  return { apply, ownerEmail, listInDirectory }
}

async function findAuthUserId(admin: SupabaseClient, email: string): Promise<string | null> {
  const wanted = email.toLowerCase()
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PAGE_SIZE })
    if (error) throw error
    const user = data.users.find((u) => u.email?.toLowerCase() === wanted)
    if (user) return user.id
    if (data.users.length < PAGE_SIZE) return null
  }
}

async function resolveOwner(admin: SupabaseClient, flagEmail: string | null): Promise<string> {
  const email = flagEmail || process.env.SEED_OWNER_EMAIL?.trim() || null

  if (email) {
    // profiles has no email column, so go through auth.users.
    const userId = await findAuthUserId(admin, email)
    if (!userId) throw new Error(`No owner profile found: no user with email ${email}.`)
    const { data, error } = await admin.from('profiles').select('id').eq('id', userId).maybeSingle()
    if (error) throw error
    if (!data) throw new Error(`No owner profile found: ${email} has no profiles row.`)
    console.log(`Owner: ${email} (${data.id})`)
    return data.id as string
  }

  const { data, error } = await admin
    .from('profiles')
    .select('id')
    .eq('role', 'admin')
    .order('created_at', { ascending: true })
    .order('id')
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (!data) {
    throw new Error(
      "No owner profile found. Pass --owner-email <email>, set SEED_OWNER_EMAIL, or make sure a profiles row has role = 'admin'."
    )
  }
  console.log(`Owner: first admin profile (${data.id})`)
  return data.id as string
}

async function hasColumn(admin: SupabaseClient, table: string, column: string): Promise<boolean> {
  const { error } = await admin.from(table).select(column).limit(1)
  if (!error) return true
  if (error.code === '42703') return false
  throw error
}

const geocodeCache = new Map<string, ServerGeocodedPlace | null>()
let placesCalls = 0
let placesHits = 0
/** Set when Google rejects the key itself, so the remaining lookups are skipped. */
let placesDenied: string | null = null

/** serverGeocodePlaceQuery hides the reason for a miss; ask Google once to tell a bad key from no result. */
async function checkPlacesKey(query: string): Promise<string | null> {
  try {
    const response = await fetch(
      `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&key=${process.env.GOOGLE_PLACES_API_KEY}`
    )
    const data = (await response.json()) as { status?: string; error_message?: string }
    if (data.status === 'REQUEST_DENIED' || data.status === 'OVER_QUERY_LIMIT') {
      return `${data.status}${data.error_message ? `: ${data.error_message}` : ''}`
    }
    return null
  } catch {
    return null
  }
}

async function geocode(query: string): Promise<ServerGeocodedPlace | null> {
  if (placesDenied) return null
  const key = query.toLowerCase()
  if (geocodeCache.has(key)) return geocodeCache.get(key) ?? null
  if (placesCalls > 0) await new Promise((resolve) => setTimeout(resolve, PLACES_DELAY_MS))
  placesCalls++
  // No hints: they would replace the city and country Google returned.
  const result = await serverGeocodePlaceQuery(query)
  if (result) placesHits++
  else if (placesCalls === 1) placesDenied = await checkPlacesKey(query)
  geocodeCache.set(key, result)
  return result
}

async function locateCity(context: LocationContext) {
  const query = buildLocationSearchQuery({ city: context.city, country: context.country })
  return query ? geocode(query) : null
}

function searchQuery(seed: PlaceSeed, withHint = true): string {
  const placeName = withHint && seed.near ? `${seed.name}, ${seed.near}` : seed.name
  return buildLocationSearchQuery({ placeName, city: seed.city, country: seed.country }) as string
}

async function locatePlace(seed: PlaceSeed): Promise<{ result: ServerGeocodedPlace } | { problem: string }> {
  const context = locationContext({ location_city: seed.city, location_country: seed.country })
  const queries = [...new Set([searchQuery(seed), searchQuery(seed, false)])]
  let problem = 'no Google Places result'
  for (const query of queries) {
    const result = await geocode(query)
    if (placesDenied) return { problem: 'Google Places key rejected' }
    if (!result) continue
    const mismatch = await geocodeMismatch(context, result, locateCity)
    if (!mismatch) return { result }
    problem = `${mismatch} (${result.formatted_address})`
  }
  return { problem }
}

function mapsUrl(seed: PlaceSeed, placeId: string | null): string {
  const params = new URLSearchParams({ api: '1', query: searchQuery(seed, false) })
  if (placeId) params.set('query_place_id', placeId)
  return `https://www.google.com/maps/search/?${params.toString()}`
}

const nameKey = (value: string | null | undefined) => (value || '').trim().toLowerCase()

function matchItem(items: ExistingItem[], name: string, used: Set<string>): ExistingItem | null {
  const key = nameKey(name)
  const free = items.filter((item) => !used.has(item.id))
  const found =
    free.find((item) => nameKey(item.place_name) === key) || free.find((item) => nameKey(item.title) === key)
  if (found) used.add(found.id)
  return found || null
}

async function loadItems(admin: SupabaseClient, boardId: string): Promise<ExistingItem[]> {
  const items: ExistingItem[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from('saved_items')
      .select('id, thumbnail_url, title, place_name, place_id, latitude, longitude, formatted_address')
      .eq('itinerary_id', boardId)
      .order('trip_position', { ascending: true, nullsFirst: false })
      .order('id')
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    items.push(...((data || []) as ExistingItem[]))
    if (!data || data.length < PAGE_SIZE) return items
  }
}

async function claimedReason(admin: SupabaseClient, board: ExistingBoard): Promise<string | null> {
  const { data, error } = await admin
    .from('board_claim_requests')
    .select('id')
    .eq('itinerary_id', board.id)
    .eq('status', 'approved')
    .limit(1)
  if (error) throw error
  if (data && data.length > 0) return 'a creator claim has been approved'
  const label = board.public_credit_label?.trim()
  if (board.public_credit_approved && ((label && label !== CREDIT_LABEL) || board.public_credit_handle)) {
    return 'it already has approved creator credit'
  }
  return null
}

async function planBoard(
  admin: SupabaseClient,
  seed: BoardSeed,
  existing: ExistingBoard | null,
  ctx: { directoryStatus: BoardDirectoryStatus; now: string; canGeocode: boolean; itemExample: boolean },
  problems: string[]
): Promise<BoardPlan> {
  const metadata: Record<string, unknown> = {
    name: seed.name,
    public_description: seed.description,
    public_credit_label: CREDIT_LABEL,
    public_credit_handle: null,
    public_credit_approved: true,
    claim_enabled: true,
    published_at: existing?.published_at || ctx.now,
    directory_status: ctx.directoryStatus,
    ...(ctx.directoryStatus === 'unlisted' ? { directory_featured: false } : {}),
  }

  console.log(`\n== ${seed.name} (${seed.slug})`)

  const skipReason = existing ? await claimedReason(admin, existing) : null
  if (skipReason) {
    console.log(`  skip board: ${skipReason}`)
    return { seed, existing, skipReason, metadata, hero: null, places: [], extras: [] }
  }

  console.log(`  ${existing ? 'update' : 'create'} board ${JSON.stringify(metadata)}`)
  const cover = existing?.cover_image_url
  const hero = !cover || isSeededBoardImage(cover) ? requireImage(`heroes/${seed.slug}`) : null
  console.log(`  cover: ${hero ? BOARD_PHOTO_CREDITS[hero]?.label || hero : 'keep existing image'}`)

  const items = existing ? await loadItems(admin, existing.id) : []
  const used = new Set<string>()
  const places: PlacePlan[] = []

  for (const [index, p] of seed.places.entries()) {
    const item = matchItem(items, p.name, used)
    const fields: Record<string, unknown> = {
      description: p.description,
      category: CATEGORY_MAP[p.category],
      location_city: p.city,
      location_country: p.country,
      trip_position: index + 1,
      notes: null,
      ...(ctx.itemExample ? { is_example: false } : {}),
    }

    let coords: Coords | null = null
    let where: string
    if (item && item.latitude != null && item.longitude != null) {
      coords = {
        latitude: Number(item.latitude),
        longitude: Number(item.longitude),
        place_id: item.place_id,
        formatted_address: item.formatted_address,
      }
      where = `keep coordinates ${coords.latitude}, ${coords.longitude}`
    } else if (!ctx.canGeocode) {
      where = 'geocoding will run on --apply'
    } else {
      const located = await locatePlace(p)
      if ('problem' in located) {
        problems.push(`${seed.slug} / ${p.name}: ${located.problem}`)
        where = `NOT GEOCODED: ${located.problem}`
      } else {
        const r = located.result
        coords = {
          latitude: r.latitude,
          longitude: r.longitude,
          place_id: r.place_id || null,
          formatted_address: r.formatted_address || item?.formatted_address || null,
        }
        Object.assign(fields, coords)
        where = `${r.place_name} -> ${r.formatted_address} (${r.latitude}, ${r.longitude})`
      }
    }

    fields.location_status = deriveLocationStatus({
      ...coords,
      place_name: item?.place_name || p.name,
      location_city: p.city,
      location_country: p.country,
    })

    console.log(`  ${item ? 'update' : 'create'} ${index + 1}. ${p.name} [${fields.category}] ${p.city}, ${p.country}`)
    console.log(`       ${where}`)
    const image = canSetThumbnail(item) ? placeImage(p) : null
    console.log(`       image: ${image ? image.split('/')[0].replace(/s$/, '') : 'keep existing'}`)
    places.push({ seed: p, existing: item, fields, coords, image })
  }

  const extras = items.filter((item) => !used.has(item.id))
  if (extras.length > 0) {
    console.log(`  remove ${extras.length} place(s) no longer on this starter board`)
    extras.forEach((item) => console.log(`       ${item.title || item.place_name || item.id}`))
  }

  if (places.every((p) => p.coords)) {
    const route = planBoardRoute(
      places.map((p) => ({ ...(p.coords as Coords), category: String(p.fields.category) })),
      { dated: Boolean(existing?.start_date || existing?.end_date) }
    )
    if (!route.isRoute) {
      console.log('  note: these places are too spread out for a route, so the board shows plain map pins')
    }
  }

  return { seed, existing, skipReason: null, metadata, hero, places, extras }
}

async function writeBoard(admin: SupabaseClient, plan: BoardPlan, ownerId: string, boardExample: boolean) {
  if (plan.hero) plan.metadata.cover_image_url = await uploadImage(admin, ownerId, plan.hero)
  for (const p of plan.places) {
    if (p.image) p.fields.thumbnail_url = await uploadImage(admin, ownerId, p.image)
  }

  let boardId = plan.existing?.id
  if (boardId) {
    const { error } = await admin.from('itineraries').update(plan.metadata).eq('id', boardId)
    if (error) throw error
  } else {
    const { data, error } = await admin
      .from('itineraries')
      .insert({
        ...plan.metadata,
        user_id: ownerId,
        public_slug: plan.seed.slug,
        ...(boardExample ? { is_example: false } : {}),
      })
      .select('id')
      .single()
    if (error) throw error
    boardId = data.id as string
  }

  for (const p of plan.places) {
    if (p.existing) {
      const { error } = await admin.from('saved_items').update(p.fields).eq('id', p.existing.id)
      if (error) throw error
      continue
    }
    const { error } = await admin.from('saved_items').insert({
      ...p.fields,
      user_id: ownerId,
      itinerary_id: boardId,
      url: mapsUrl(p.seed, p.coords?.place_id ?? null),
      platform: 'Web',
      status: 'saved',
      title: p.seed.name,
      place_name: p.seed.name,
    })
    if (error) throw error
  }

  if (plan.extras.length > 0) {
    const { error } = await admin.from('saved_items').delete().in(
      'id',
      plan.extras.map((item) => item.id)
    )
    if (error) throw error
  }
  console.log(`Saved ${plan.seed.slug}`)
}

function printTable(headers: string[], rows: string[][]) {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)))
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd()
  console.log(line(headers))
  console.log(line(widths.map((w) => '-'.repeat(w))))
  rows.forEach((r) => console.log(line(r)))
}

function printSummary(plans: BoardPlan[]) {
  console.log('\nCreator starter boards')
  printTable(
    ['Live URL', 'Places', 'Geocoded', 'Outreach link'],
    plans.map((plan) => {
      const url = `${SITE_URL}/board/${plan.seed.slug}`
      if (plan.skipReason) return [url, '-', '-', '(skipped: already claimed)']
      const geocoded = plan.places.filter((p) => p.coords && hasFiniteCoords(p.coords)).length
      return [url, String(plan.places.length), String(geocoded), `${url}?${OUTREACH_QUERY}`]
    })
  )
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  loadLocalEnv()

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  }

  const googleKey = process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY
  if (!googleKey && options.apply) {
    throw new Error('Missing GOOGLE_PLACES_API_KEY (or GOOGLE_MAPS_API_KEY). Nothing was written.')
  }
  if (googleKey) process.env.GOOGLE_PLACES_API_KEY = googleKey

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

  console.log(options.apply ? 'Applying changes.' : 'Dry run. Nothing will be written. Add --apply to save.')
  if (!googleKey) console.log('No Google Places key set. Geocoding will run on --apply.')

  const ownerId = await resolveOwner(admin, options.ownerEmail)
  const directoryStatus: BoardDirectoryStatus = options.listInDirectory ? 'approved' : 'unlisted'
  const [boardExample, itemExample] = await Promise.all([
    hasColumn(admin, 'itineraries', 'is_example'),
    hasColumn(admin, 'saved_items', 'is_example'),
  ])

  const { data, error } = await admin
    .from('itineraries')
    .select(
      'id, user_id, public_slug, published_at, public_credit_label, public_credit_handle, public_credit_approved, start_date, end_date, cover_image_url'
    )
    .in(
      'public_slug',
      BOARDS.map((b) => b.slug)
    )
  if (error) throw error
  const existingBySlug = new Map(((data || []) as ExistingBoard[]).map((b) => [b.public_slug, b]))

  const foreign = [...existingBySlug.values()].filter((b) => b.user_id !== ownerId)
  if (foreign.length > 0) {
    throw new Error(
      `These slugs belong to another owner: ${foreign.map((b) => b.public_slug).join(', ')}. Nothing was written.`
    )
  }

  // Plan and geocode everything first, so a failed lookup never leaves a half-seeded board.
  const problems: string[] = []
  const ctx = { directoryStatus, now: new Date().toISOString(), canGeocode: Boolean(googleKey), itemExample }
  const plans: BoardPlan[] = []
  for (const seed of BOARDS) {
    plans.push(await planBoard(admin, seed, existingBySlug.get(seed.slug) ?? null, ctx, problems))
  }

  console.log(`\nGoogle Places lookups: ${placesCalls}`)
  if (placesDenied) {
    console.log(
      `Google Places rejected the key (${placesDenied}). Use a server key without website restrictions for GOOGLE_PLACES_API_KEY.`
    )
  } else if (placesCalls > 0 && placesHits === 0) {
    console.log(
      'Every Google Places lookup failed. Check that GOOGLE_PLACES_API_KEY is a server key without website restrictions.'
    )
  }
  if (problems.length > 0) {
    const detail = placesDenied ? '' : `\n  ${problems.join('\n  ')}`
    const message = `${problems.length} place(s) could not be geocoded.${detail}`
    if (options.apply) throw new Error(`${message}\nNothing was written.`)
    console.log(`${message}\n--apply would stop here.`)
  }

  if (!options.apply) {
    console.log('Dry run complete. Nothing was written.')
    return
  }

  for (const plan of plans) {
    if (!plan.skipReason) await writeBoard(admin, plan, ownerId, boardExample)
  }
  printSummary(plans)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
