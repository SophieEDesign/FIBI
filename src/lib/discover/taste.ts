/**
 * Deterministic taste ranking for For you.
 * Pure functions only: callers load the data and pass it in.
 */

import { boardPlace, boardRegionLabel, isThemedBoardLabel } from '@/lib/discover/board-regions'
import { BROAD_PLACES, containsWords, experiencePlaces, normaliseText, placeParts } from '@/lib/discover/places'
import {
  CATEGORY_LABELS,
  isExperienceCategory,
  type CatalogueItem,
  type ExperienceCategory,
} from '@/lib/discover/types'
import type { GuideCard } from '@/lib/travel-guides-shared'
import type { ApprovedDirectoryBoard } from '@/types/database'

/** Every tuning number in one place. A plain save is worth 2 so halves stay whole. */
export const TASTE_WEIGHTS = {
  save: 2,
  liked: 4,
  onTrip: 3,
  visited: 1,
  tripName: 3,
  home: 1,
  signupGuide: 1,
  country: 1,
  category: 3,
  tag: 2,
  place: 4,
  seasonal: 4,
  chip: 6,
  family: 2,
  /** Caps how far one repeated signal can run. */
  maxAffinity: 12,
  seasonalDays: 60,
  diversityCap: 3,
  shortlistSize: 8,
  minShortlist: 4,
} as const

/** Legacy saved_items categories mapped onto experience categories and tags. */
export const LEGACY_CATEGORY_MAP: Record<string, { categories: ExperienceCategory[]; tags: string[] }> = {
  food: { categories: ['restaurant'], tags: [] },
  stay: { categories: ['places_to_stay', 'weekend_break', 'holiday'], tags: [] },
  nature: { categories: ['day_out', 'activity'], tags: ['nature'] },
  activity: { categories: ['activity', 'attraction'], tags: [] },
  city: { categories: ['weekend_break'], tags: [] },
  beach: { categories: ['day_out'], tags: ['coast'] },
}

export type TasteChipId =
  | 'day_out'
  | 'weekend_escape'
  | 'food_drink'
  | 'coast_nature'
  | 'city_break'
  | 'family_days'
  | 'festivals_events'
  | 'hidden_gems'
  | 'relaxing'

export interface TasteChip {
  id: TasteChipId
  label: string
  /** Reads after "Because you like". */
  vibe: string
  categories: ExperienceCategory[]
  tags: string[]
}

export const TASTE_CHIPS: readonly TasteChip[] = [
  { id: 'day_out', label: 'Day out', vibe: 'days out', categories: ['day_out', 'attraction'], tags: ['day out', 'days out'] },
  { id: 'weekend_escape', label: 'Weekend escape', vibe: 'weekend escapes', categories: ['weekend_break', 'holiday', 'places_to_stay'], tags: ['escape', 'escapes', 'weekend'] },
  { id: 'food_drink', label: 'Food & drink', vibe: 'food and drink', categories: ['restaurant'], tags: ['food', 'drink'] },
  { id: 'coast_nature', label: 'Coast & nature', vibe: 'coast and nature', categories: [], tags: ['coast', 'nature', 'walking', 'wildlife', 'outdoors'] },
  { id: 'city_break', label: 'City break', vibe: 'city breaks', categories: [], tags: ['city', 'city break'] },
  { id: 'family_days', label: 'Family days', vibe: 'family days', categories: [], tags: ['family', 'kids'] },
  { id: 'festivals_events', label: 'Festivals & events', vibe: 'festivals and events', categories: ['festival', 'event', 'concert'], tags: ['festival', 'festivals', 'events', 'music'] },
  { id: 'hidden_gems', label: 'Hidden gems', vibe: 'hidden gems', categories: [], tags: ['hidden gem', 'hidden gems'] },
  { id: 'relaxing', label: 'Something relaxing', vibe: 'something relaxing', categories: [], tags: ['relax', 'relaxing', 'spa', 'gardens'] },
]

export const MAX_TASTE_CHIPS = 6

const CHIP_BY_ID = new Map<string, TasteChip>(TASTE_CHIPS.map((chip) => [chip.id, chip]))

export function isTasteChipId(value: unknown): value is TasteChipId {
  return typeof value === 'string' && CHIP_BY_ID.has(value)
}

export function tasteChip(id: TasteChipId): TasteChip {
  return CHIP_BY_ID.get(id)!
}

/** Validate a taste preferences payload. Unknown chips and more than six are rejected. */
export function parseTastePreferences(
  input: unknown
): { ok: true; chips: TasteChipId[] } | { ok: false; error: string } {
  const raw = input && typeof input === 'object' ? (input as { chips?: unknown }).chips : undefined
  if (!Array.isArray(raw)) return { ok: false, error: 'Those picks could not be read.' }
  const chips: TasteChipId[] = []
  for (const value of raw) {
    if (!isTasteChipId(value)) return { ok: false, error: 'One of those picks is not on the list.' }
    if (!chips.includes(value)) chips.push(value)
  }
  if (chips.length > MAX_TASTE_CHIPS) return { ok: false, error: `Pick up to ${MAX_TASTE_CHIPS}.` }
  return { ok: true, chips }
}

/** Read stored preferences leniently, dropping anything no longer offered. */
export function readTastePreferences(stored: unknown): TasteChipId[] {
  const raw = stored && typeof stored === 'object' ? (stored as { chips?: unknown }).chips : undefined
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter(isTasteChipId))].slice(0, MAX_TASTE_CHIPS)
}

/** Keyword hints for experiences and boards that have no tags yet. */
const TAG_HINTS: Array<[string, RegExp]> = [
  ['coast', /\b(coast|coastal|coastline|beach|beaches|sea|seafront|seaside|shore|harbour|cove|surf|pier|cliffs?)\b/],
  ['nature', /\b(nature|forest|woods?|woodland|heath|lakes?|lakeside|mountains?|countryside|landscape|fells?|rainforest)\b/],
  ['walking', /\b(walk|walks|walking|trails?|paths?|hike|hiking)\b/],
  ['wildlife', /\b(wildlife|safari|ponies|birds?)\b/],
  ['outdoors', /\b(outdoors?|camping|picnic)\b/],
  ['food', /\b(food|fish and chips|restaurants?|cafes?|lunch|dining|street food)\b/],
  ['drink', /\b(wine|pub|pubs|bars?|brewery|cocktails?)\b/],
  ['city', /\b(city|cities|london|edinburgh|bath|brighton|manchester|york|bristol|paris|barcelona)\b/],
  ['family', /\b(family|families|kids?|children|child|safari|theme park|zoo|aquarium|studio tour|disneyland|indoor|maze|ice skating|rides)\b/],
  ['festival', /\b(festivals?|carnival|fringe)\b/],
  ['events', /\b(events?|concerts?|gigs?|shows?)\b/],
  ['hidden gem', /\b(hidden|gems?|beyond the obvious|completely different|quiet corners|tucked|off the beaten|world apart|village|lanes|cove|abbey|fell|lakeside|lower league|hillside)\b/],
  ['relax', /\b(relax|relaxing|calm|quieter|restore|gentle|quiet stretches)\b/],
  ['spa', /\b(spas?|thermal|wellness)\b/],
  ['gardens', /\b(gardens?)\b/],
  ['rainy day', /\b(rainy|indoor|covered)\b/],
  ['couples', /\b(couples?|romantic)\b/],
  ['day out', /\b(days? out|day trips?)\b/],
  ['escape', /\b(escapes?|weekends?|getaways?|cottage)\b/],
]

function hintTags(text: string): string[] {
  const normalised = normaliseText(text)
  return TAG_HINTS.filter(([, re]) => re.test(normalised)).map(([tag]) => tag)
}

/** Stored tags plus inferred ones. Inferred tags only feed For you ranking. */
export function experienceTags(item: CatalogueItem): string[] {
  const tags = new Set((item.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean))
  for (const tag of hintTags(`${item.title} ${item.summary}`)) tags.add(tag)
  if (item.familyFriendly === true) tags.add('family')
  if (item.adultsOnly === true) tags.delete('family')
  if (item.city && /\b(london|edinburgh|bath|brighton|manchester|york|bristol|paris|barcelona)\b/.test(normaliseText(item.city))) {
    tags.add('city')
  }
  return [...tags]
}

export interface TasteSave {
  experience_id?: string | null
  experience_kind?: string | null
  category?: string | null
  title?: string | null
  place_name?: string | null
  location_city?: string | null
  location_country?: string | null
  formatted_address?: string | null
  liked?: boolean | null
  visited?: boolean | null
  planned?: boolean | null
  itinerary_id?: string | null
  url?: string | null
  official_url?: string | null
  is_example?: boolean | null
}

export interface TasteTrip {
  id: string
  name: string
  is_example?: boolean | null
}

export interface TasteInput {
  saves?: TasteSave[]
  /** Extra rows used only to exclude what is already saved. */
  exclusions?: TasteSave[]
  trips?: TasteTrip[]
  home?: { origin_town?: string | null; child_ages?: number[] | null } | null
  chips?: TasteChipId[]
  signupGuide?: Pick<GuideCard, 'destination_name' | 'city' | 'country'> | null
  catalogue: CatalogueItem[]
  boards?: ApprovedDirectoryBoard[]
}

interface PlaceSignal {
  label: string
  weight: number
  /** Weight that came from trips. */
  tripWeight: number
  /** The strongest single save behind this place. */
  source: { title: string; weight: number } | null
  saves: number
}

interface Signal {
  weight: number
  source: { title: string; weight: number } | null
  saves: number
}

export interface SavedIndex {
  experienceIds: Set<string>
  slugs: Set<string>
  urls: Set<string>
  titles: Set<string>
}

export interface TasteProfile {
  categories: Map<ExperienceCategory, Signal>
  tags: Map<string, Signal>
  places: Map<string, PlaceSignal>
  chips: TasteChipId[]
  hasChildren: boolean
  saved: SavedIndex
  /** Real saves, place-naming trips and chosen chips. */
  signalCount: number
}

export type ReasonKind = 'saved_place' | 'trip' | 'category' | 'tag' | 'taste' | 'seasonal' | 'home' | 'guide'

export interface TasteScore {
  score: number
  reason: string | null
  reasonKind: ReasonKind | null
}

function normaliseUrl(value: string | null | undefined): string {
  const raw = (value ?? '').trim()
  if (!raw) return ''
  try {
    const url = new URL(raw)
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    const path = url.pathname.replace(/\/+$/, '')
    return `${host}${path}${url.search}`
  } catch {
    return raw.toLowerCase().replace(/\/+$/, '')
  }
}

function slugFromUrl(value: string | null | undefined): string | null {
  const match = /\/discover\/([a-z0-9-]+)(?:[/?#]|$)/i.exec(value ?? '')
  return match ? match[1].toLowerCase() : null
}

/**
 * Index what someone has already saved.
 * A URL only counts when the row is not linked to an experience, and when no other
 * catalogue item shares that URL.
 */
export function buildSavedIndex(rows: TasteSave[], catalogue: CatalogueItem[] = []): SavedIndex {
  const index: SavedIndex = { experienceIds: new Set(), slugs: new Set(), urls: new Set(), titles: new Set() }
  const slugById = new Map<string, string>()
  const urlCounts = new Map<string, number>()
  for (const item of catalogue) {
    if (item.experienceId) slugById.set(item.experienceId, item.slug || item.id)
    const url = normaliseUrl(item.officialUrl)
    if (url) urlCounts.set(url, (urlCounts.get(url) ?? 0) + 1)
  }
  for (const row of rows) {
    if (row.experience_id) {
      index.experienceIds.add(row.experience_id)
      const slug = slugById.get(row.experience_id)
      if (slug) index.slugs.add(slug)
      else if (!/^[0-9a-f]{8}-/i.test(row.experience_id)) index.slugs.add(row.experience_id)
    }
    for (const value of [row.url, row.official_url]) {
      const slug = slugFromUrl(value)
      if (slug) index.slugs.add(slug)
      if (row.experience_id) continue
      const url = normaliseUrl(value)
      if (url && (urlCounts.get(url) ?? 0) <= 1) index.urls.add(url)
    }
    const title = normaliseText(row.title)
    if (title) index.titles.add(title)
  }
  return index
}

export function isSavedExperience(item: CatalogueItem, index: SavedIndex): boolean {
  if (item.experienceId && index.experienceIds.has(item.experienceId)) return true
  if (index.slugs.has(item.id) || (item.slug && index.slugs.has(item.slug))) return true
  const url = normaliseUrl(item.officialUrl)
  if (url && index.urls.has(url)) return true
  const title = normaliseText(item.title)
  return Boolean(title && index.titles.has(title))
}

function saveWeight(row: TasteSave): number {
  let weight: number = TASTE_WEIGHTS.save
  if (row.liked) weight = TASTE_WEIGHTS.liked
  else if (row.itinerary_id || row.planned) weight = TASTE_WEIGHTS.onTrip
  if (row.visited) weight = Math.max(TASTE_WEIGHTS.visited, Math.round(weight / 2))
  return weight
}

function bumpSignal<K>(map: Map<K, Signal>, key: K, weight: number, title: string | null) {
  const prev = map.get(key) ?? { weight: 0, source: null, saves: 0 }
  prev.weight += weight
  prev.saves += 1
  if (title && (!prev.source || weight > prev.source.weight)) prev.source = { title, weight }
  map.set(key, prev)
}

function bumpPlace(
  map: Map<string, PlaceSignal>,
  label: string,
  weight: number,
  options: { title?: string | null; fromTrip?: boolean } = {}
) {
  const key = normaliseText(label)
  if (!key || BROAD_PLACES.has(key)) return
  const prev = map.get(key) ?? { label: label.trim(), weight: 0, tripWeight: 0, source: null, saves: 0 }
  prev.weight += weight
  if (options.fromTrip) prev.tripWeight += weight
  if (options.title) {
    prev.saves += 1
    if (!prev.source || weight > prev.source.weight) prev.source = { title: options.title, weight }
  }
  map.set(key, prev)
}

/** Known places from the catalogue and ready-made boards. */
export function knownPlaces(catalogue: CatalogueItem[], boards: ApprovedDirectoryBoard[] = []): Map<string, string> {
  const places = new Map<string, string>()
  const add = (label: string | null | undefined) => {
    const key = normaliseText(label)
    if (label && key && !BROAD_PLACES.has(key) && !places.has(key)) places.set(key, label.trim())
  }
  for (const item of catalogue) for (const place of experiencePlaces(item)) add(place)
  for (const board of boards) add(boardPlace(board))
  return places
}

function placesIn(text: string | null | undefined, known: Map<string, string>): string[] {
  const haystack = normaliseText(text)
  if (!haystack) return []
  const out: string[] = []
  for (const [key, label] of known) if (containsWords(haystack, key)) out.push(label)
  return out
}

/** Places named in a trip name, for example "Cornwall weekend" gives Cornwall. */
export function tripPlaces(name: string, known: Map<string, string>): string[] {
  const normalised = normaliseText(name)
  const words = new Set(normalised.split(' ').filter((w) => w.length >= 4))
  const out: string[] = []
  for (const [key, label] of known) {
    const parts = key.split(' ')
    if (parts.length === 1 ? words.has(key) : containsWords(normalised, key) && parts.some((p) => p.length >= 4)) {
      out.push(label)
    }
  }
  return out
}

export function buildTasteProfile(input: TasteInput): TasteProfile {
  const saves = (input.saves ?? []).filter((row) => row.is_example !== true)
  const trips = (input.trips ?? []).filter((trip) => trip.is_example !== true)
  const chips = [...new Set((input.chips ?? []).filter(isTasteChipId))].slice(0, MAX_TASTE_CHIPS)
  const known = knownPlaces(input.catalogue, input.boards)
  const byId = new Map<string, CatalogueItem>()
  for (const item of input.catalogue) if (item.experienceId) byId.set(item.experienceId, item)

  const categories = new Map<ExperienceCategory, Signal>()
  const tags = new Map<string, Signal>()
  const places = new Map<string, PlaceSignal>()

  for (const row of saves) {
    const weight = saveWeight(row)
    const title = row.title?.trim() || row.place_name?.trim() || null
    const linked = row.experience_id ? byId.get(row.experience_id) : undefined
    const onTrip = Boolean(row.itinerary_id || row.planned)

    const savedKind = row.experience_kind === 'accommodation' ? 'places_to_stay' : row.experience_kind
    const kind = savedKind && isExperienceCategory(savedKind) ? savedKind : linked?.category
    const rowTags = new Set<string>()
    if (kind) {
      bumpSignal(categories, kind, weight, title)
    } else {
      const legacy = LEGACY_CATEGORY_MAP[(row.category ?? '').trim().toLowerCase()]
      for (const category of legacy?.categories ?? []) bumpSignal(categories, category, weight, title)
      for (const tag of legacy?.tags ?? []) rowTags.add(tag)
    }
    if (linked) for (const tag of experienceTags(linked)) rowTags.add(tag)
    for (const tag of rowTags) bumpSignal(tags, tag, weight, title)

    const rowPlaces = new Map<string, string>()
    const addPlace = (label: string) => {
      const key = normaliseText(label)
      if (key && !BROAD_PLACES.has(key) && !rowPlaces.has(key)) rowPlaces.set(key, known.get(key) ?? label.trim())
    }
    for (const part of placeParts(row.location_city)) addPlace(part)
    for (const place of placesIn(row.formatted_address, known)) addPlace(place)
    for (const place of placesIn(row.place_name, known)) addPlace(place)
    if (linked) for (const place of experiencePlaces(linked)) addPlace(place)
    for (const label of rowPlaces.values()) bumpPlace(places, label, weight, { title, fromTrip: onTrip })

    const country = row.location_country?.trim()
    const countryKey = normaliseText(country)
    if (country && countryKey && !BROAD_PLACES.has(countryKey) && !rowPlaces.has(countryKey)) {
      bumpPlace(places, country, TASTE_WEIGHTS.country)
    }
  }

  let tripSignals = 0
  for (const trip of trips) {
    const found = tripPlaces(trip.name, known)
    if (found.length > 0) tripSignals += 1
    for (const place of found) bumpPlace(places, place, TASTE_WEIGHTS.tripName, { fromTrip: true })
  }

  for (const part of placeParts(input.home?.origin_town)) bumpPlace(places, part, TASTE_WEIGHTS.home)

  if (input.signupGuide) {
    const guidePlace = input.signupGuide.city || input.signupGuide.destination_name || input.signupGuide.country
    if (guidePlace) bumpPlace(places, guidePlace, TASTE_WEIGHTS.signupGuide)
  }

  const exclusionRows = [...saves, ...(input.exclusions ?? []).filter((row) => row.is_example !== true)]

  return {
    categories,
    tags,
    places,
    chips,
    hasChildren: (input.home?.child_ages?.length ?? 0) > 0,
    saved: buildSavedIndex(exclusionRows, input.catalogue),
    signalCount: saves.length + tripSignals + chips.length,
  }
}

export function isPersonalised(taste: TasteProfile): boolean {
  return taste.signalCount > 0
}

const cap = (weight: number) => Math.min(weight, TASTE_WEIGHTS.maxAffinity)

interface Contribution {
  value: number
  reason: string | null
  kind: ReasonKind
}

function finish(parts: Contribution[]): TasteScore {
  const score = parts.reduce((sum, p) => sum + p.value, 0)
  let best: Contribution | null = null
  for (const part of parts) {
    if (part.value > 0 && part.reason && (!best || part.value > best.value)) best = part
  }
  return { score, reason: best?.reason ?? null, reasonKind: best?.kind ?? null }
}

function placeContribution(place: PlaceSignal, grouped = false): Contribution {
  const value = cap(place.weight) * TASTE_WEIGHTS.place
  if (place.tripWeight > 0 && place.tripWeight * 2 >= place.weight) {
    return { value, reason: `Near your ${place.label} plans`, kind: 'trip' }
  }
  if (place.source) {
    const reason =
      grouped && place.saves > 1
        ? `Because you saved places in ${place.label}`
        : `Because you saved ${place.source.title}`
    return { value, reason, kind: 'saved_place' }
  }
  return { value, reason: null, kind: 'home' }
}

function bestPlace(taste: TasteProfile, labels: string[], text = ''): PlaceSignal | null {
  const keys = new Set(labels.map(normaliseText).filter(Boolean))
  const haystack = normaliseText(text)
  let best: PlaceSignal | null = null
  for (const [key, place] of taste.places) {
    const hit = keys.has(key) || [...keys].some((k) => containsWords(k, key)) || containsWords(haystack, key)
    if (hit && (!best || place.weight > best.weight)) best = place
  }
  return best
}

function tagContribution(taste: TasteProfile, tags: string[]): Contribution | null {
  let best: { tag: string; signal: Signal } | null = null
  let total = 0
  for (const tag of tags) {
    const signal = taste.tags.get(tag)
    if (!signal) continue
    total += signal.weight
    if (!best || signal.weight > best.signal.weight) best = { tag, signal }
  }
  if (!best) return null
  return {
    value: cap(total) * TASTE_WEIGHTS.tag,
    reason: best.signal.source ? `Because you saved ${best.signal.source.title}` : null,
    kind: 'tag',
  }
}

function categoryContribution(taste: TasteProfile, category: ExperienceCategory): Contribution | null {
  const signal = taste.categories.get(category)
  if (!signal) return null
  return {
    value: cap(signal.weight) * TASTE_WEIGHTS.category,
    reason: `More ${CATEGORY_LABELS[category].toLowerCase()}`,
    kind: 'category',
  }
}

function chipContributions(taste: TasteProfile, categories: ExperienceCategory[], tags: string[]): Contribution[] {
  const out: Contribution[] = []
  for (const id of taste.chips) {
    const chip = tasteChip(id)
    const hit = chip.categories.some((c) => categories.includes(c)) || chip.tags.some((t) => tags.includes(t))
    if (hit) out.push({ value: TASTE_WEIGHTS.chip, reason: `Because you like ${chip.vibe}`, kind: 'taste' })
  }
  return out
}

function dayNumber(iso: string): number {
  const time = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`)
  return Number.isNaN(time) ? NaN : Math.floor(time / 86_400_000)
}

/** True when an experience is coming up soon or in season this month or next. */
export function isSeasonal(item: CatalogueItem, now: Date): boolean {
  const today = Math.floor(now.getTime() / 86_400_000)
  const horizon = today + TASTE_WEIGHTS.seasonalDays
  const within = (start: string, end: string | null) => {
    const s = dayNumber(start)
    const e = end ? dayNumber(end) : s
    return !Number.isNaN(s) && s <= horizon && (Number.isNaN(e) ? s : e) >= today
  }

  if (item.schedule.type === 'recurring') {
    const month = now.getUTCMonth() + 1
    const next = (month % 12) + 1
    return item.schedule.months.includes(month) || item.schedule.months.includes(next)
  }
  const occurrences = (item.occurrences ?? []).filter((o) => o.status !== 'cancelled')
  if (item.schedule.type === 'fixed') {
    if (within(item.schedule.start, item.schedule.end)) return true
    return occurrences.some((o) => within(o.start_date, o.end_date))
  }
  return occurrences.some((o) => within(o.start_date, o.end_date))
}

export function scoreExperience(item: CatalogueItem, taste: TasteProfile, now: Date = new Date()): TasteScore {
  const parts: Contribution[] = []
  const tags = experienceTags(item)

  const place = bestPlace(taste, experiencePlaces(item))
  if (place) parts.push(placeContribution(place))

  parts.push(...chipContributions(taste, [item.category], tags))

  const category = categoryContribution(taste, item.category)
  if (category) parts.push(category)

  const tag = tagContribution(taste, tags)
  if (tag) parts.push(tag)

  if (taste.hasChildren && (item.familyFriendly === true || tags.includes('family'))) {
    parts.push({ value: TASTE_WEIGHTS.family, reason: null, kind: 'home' })
  }

  if (isSeasonal(item, now)) parts.push({ value: TASTE_WEIGHTS.seasonal, reason: 'Coming up soon', kind: 'seasonal' })

  return finish(parts)
}

const BOARD_CATEGORY_HINTS: Array<[ExperienceCategory, RegExp]> = [
  ['festival', /\bfestivals?\b/],
  ['event', /\bevents?\b/],
  ['concert', /\bconcerts?\b/],
  ['restaurant', /\b(food|restaurants?|dining)\b/],
  ['day_out', /\bdays? out\b/],
  ['activity', /\b(adventures?|activit(y|ies))\b/],
  ['attraction', /\battractions?\b/],
  ['weekend_break', /\b(weekends?|escapes?|getaways?)\b/],
  ['holiday', /\bholidays?\b/],
  ['places_to_stay', /\b(hotels?|stays?)\b/],
  ['sport', /\bsports?\b/],
]

function categoriesIn(text: string): ExperienceCategory[] {
  const normalised = normaliseText(text)
  return BOARD_CATEGORY_HINTS.filter(([, re]) => re.test(normalised)).map(([c]) => c)
}

export function scoreBoard(
  board: ApprovedDirectoryBoard,
  taste: TasteProfile,
  regionLabel: string | null = boardRegionLabel(board)
): TasteScore {
  const parts: Contribution[] = []
  const text = `${board.name} ${board.public_description ?? ''}`
  const themed = isThemedBoardLabel(regionLabel)
  const placeLabels = regionLabel && !themed ? [regionLabel] : []
  const place = bestPlace(taste, placeLabels, board.name)
  if (place) parts.push(placeContribution(place, true))

  const vibeText = `${text} ${themed ? regionLabel : ''}`
  const tags = hintTags(vibeText)
  const categories = categoriesIn(vibeText)
  parts.push(...chipContributions(taste, categories, tags))

  let bestCategory: Contribution | null = null
  for (const category of categories) {
    const c = categoryContribution(taste, category)
    if (c && (!bestCategory || c.value > bestCategory.value)) bestCategory = c
  }
  if (bestCategory) parts.push(bestCategory)

  const tag = tagContribution(taste, tags)
  if (tag) parts.push(tag)

  return finish(parts)
}

export function scoreGuide(guide: GuideCard, taste: TasteProfile): TasteScore {
  const parts: Contribution[] = []
  const labels = [guide.destination_name, guide.city, guide.country].filter((v): v is string => Boolean(v?.trim()))
  const place = bestPlace(taste, labels, guide.title)
  if (place) {
    const c = placeContribution(place, true)
    if (c.kind === 'saved_place') parts.push({ ...c, reason: `Because you saved places in ${place.label}` })
    else parts.push(c.reason ? c : { ...c, reason: `More from ${place.label}`, kind: 'guide' })
  }
  const tags = hintTags(`${guide.title} ${guide.excerpt ?? ''}`)
  parts.push(...chipContributions(taste, categoriesIn(guide.title), tags))
  return finish(parts)
}

export interface Ranked<T> {
  item: T
  score: number
  reason: string | null
  reasonKind: ReasonKind | null
}

function stableSort<T>(rows: Ranked<T>[], featured: (item: T) => boolean): Ranked<T>[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort(
      (a, b) =>
        b.row.score - a.row.score ||
        Number(featured(b.row.item)) - Number(featured(a.row.item)) ||
        a.index - b.index
    )
    .map(({ row }) => row)
}

/** Sort every board by taste. Ties keep the directory order. */
export function rankBoards(boards: ApprovedDirectoryBoard[], taste: TasteProfile): Ranked<ApprovedDirectoryBoard>[] {
  const rows = boards.map((board) => ({ item: board, ...scoreBoard(board, taste, boardRegionLabel(board)) }))
  return stableSort(rows, () => false)
}

export function rankGuides(guides: GuideCard[], taste: TasteProfile, limit = 3): Ranked<GuideCard>[] {
  const rows = guides
    .map((guide) => ({ item: guide, ...scoreGuide(guide, taste) }))
    .filter((row) => row.score > 0)
  return stableSort(rows, (g) => Boolean(g.featured)).slice(0, limit)
}

/** Take items in order, holding back repeats of one place or category until others run out. */
export function diversify<T extends { item: CatalogueItem }>(
  rows: T[],
  limit: number,
  capPerGroup: number = TASTE_WEIGHTS.diversityCap
): T[] {
  const picked: T[] = []
  const held: T[] = []
  const byPlace = new Map<string, number>()
  const byCategory = new Map<string, number>()
  for (const row of rows) {
    if (picked.length >= limit) break
    const place = normaliseText(row.item.where)
    const category = row.item.category
    if ((byPlace.get(place) ?? 0) >= capPerGroup || (byCategory.get(category) ?? 0) >= capPerGroup) {
      held.push(row)
      continue
    }
    picked.push(row)
    byPlace.set(place, (byPlace.get(place) ?? 0) + 1)
    byCategory.set(category, (byCategory.get(category) ?? 0) + 1)
  }
  for (const row of held) {
    if (picked.length >= limit) break
    picked.push(row)
  }
  return picked
}

export function rankExperiences(
  catalogue: CatalogueItem[],
  taste: TasteProfile,
  now: Date = new Date(),
  limit: number = TASTE_WEIGHTS.shortlistSize
): Ranked<CatalogueItem>[] {
  const rows = stableSort(
    catalogue
      .filter((item) => !isSavedExperience(item, taste.saved))
      .map((item) => ({ item, ...scoreExperience(item, taste, now) })),
    (item) => Boolean(item.featured)
  )
  const matched = rows.filter((row) => row.score > 0)
  const picked = diversify(matched, limit)
  if (picked.length >= TASTE_WEIGHTS.minShortlist) return picked
  const fillers = rows.filter((row) => row.score <= 0)
  return diversify([...picked, ...fillers], Math.min(limit, TASTE_WEIGHTS.minShortlist))
}
