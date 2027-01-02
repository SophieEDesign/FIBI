/**
 * Curated Discover regions. Client-safe: no server-only imports.
 * Geographic names from REGION_BY_SLUG are reused; themed board labels are omitted.
 */

import { containsWords, normaliseText, placeParts, placeSlug } from '@/lib/discover/places'
import type { CatalogueItem } from '@/lib/discover/types'

export interface DiscoverRegion {
  slug: string
  label: string
  /** Localities and alternate names that belong to this region. */
  aliases: readonly string[]
  /** Child regions whose experiences also belong here, for example North Wales under Wales. */
  includes?: readonly string[]
}

/**
 * Ordered Discover destinations. Only these labels appear as Place filters.
 * Devon is listed so a future published experience can surface it, but empty regions stay hidden.
 */
export const DISCOVER_REGIONS: readonly DiscoverRegion[] = [
  { slug: 'london', label: 'London', aliases: ['hyde park', 'notting hill', 'borough'] },
  { slug: 'cornwall', label: 'Cornwall', aliases: ['bodelva', 'newquay', 'fistral', 'marazion'] },
  { slug: 'devon', label: 'Devon', aliases: [] },
  { slug: 'dorset', label: 'Dorset', aliases: ['west lulworth', 'lulworth', 'lulworth cove', 'durdle door'] },
  { slug: 'hampshire', label: 'Hampshire', aliases: ['new forest', 'portsmouth', 'fratton', 'eastleigh', 'southampton'] },
  { slug: 'wiltshire', label: 'Wiltshire', aliases: ['stonehenge', 'longleat', 'salisbury'] },
  { slug: 'somerset', label: 'Somerset', aliases: ['bath'] },
  { slug: 'gloucestershire', label: 'Gloucestershire', aliases: ['cotswolds', 'bibury'] },
  { slug: 'cumbria', label: 'Cumbria', aliases: ['windermere', 'lake district', 'lakes'] },
  { slug: 'east-sussex', label: 'East Sussex', aliases: ['brighton'] },
  { slug: 'hertfordshire', label: 'Hertfordshire', aliases: ['leavesden', 'watford'] },
  { slug: 'north-yorkshire', label: 'North Yorkshire', aliases: ['whitby', 'york'] },
  { slug: 'scotland', label: 'Scotland', aliases: ['edinburgh', 'glasgow', 'highlands'] },
  {
    slug: 'wales',
    label: 'Wales',
    aliases: ['pembrokeshire', 'pembroke'],
    includes: ['north-wales'],
  },
  { slug: 'north-wales', label: 'North Wales', aliases: ['snowdonia', 'eryri', 'anglesey', 'bangor', 'conwy'] },
  { slug: 'faroe-islands', label: 'Faroe Islands', aliases: ['torshavn', 'tórshavn', 'foroyar', 'føroyar'] },
  { slug: 'france', label: 'France', aliases: ['marne-la-vallee', 'marne-la-vallée', 'paris', 'disneyland paris'] },
]

const REGION_BY_SLUG = new Map(DISCOVER_REGIONS.map((region) => [region.slug, region]))

export type DiscoverPlaceFields = Pick<CatalogueItem, 'where' | 'city' | 'region' | 'country'>

export function discoverRegionBySlug(slug: string | null | undefined): DiscoverRegion | undefined {
  const key = placeSlug(slug)
  return key ? REGION_BY_SLUG.get(key) : undefined
}

export function isCuratedDiscoverRegion(slug: string | null | undefined): boolean {
  return Boolean(discoverRegionBySlug(slug))
}

function placeValues(item: DiscoverPlaceFields): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of [item.city, item.region, item.country, ...placeParts(item.where)]) {
    const label = raw?.trim()
    const key = normaliseText(label)
    if (!label || !key || seen.has(key)) continue
    seen.add(key)
    out.push(label)
  }
  return out
}

/** Exact normalised value, or the needle as whole words inside that value. */
function matchesName(value: string, name: string): boolean {
  const haystack = normaliseText(value)
  const needle = normaliseText(name)
  if (!haystack || !needle) return false
  return haystack === needle || containsWords(haystack, needle)
}

function matchesRegionDirectly(item: DiscoverPlaceFields, region: DiscoverRegion): boolean {
  const names = [region.label, ...region.aliases]
  return placeValues(item).some((value) => names.some((name) => matchesName(value, name)))
}

/** Curated region slugs this experience belongs to, each counted once. */
export function curatedRegionsForExperience(item: DiscoverPlaceFields): string[] {
  const matched = new Set<string>()
  for (const region of DISCOVER_REGIONS) {
    if (matchesRegionDirectly(item, region)) matched.add(region.slug)
  }
  for (const region of DISCOVER_REGIONS) {
    if (!region.includes) continue
    if (region.includes.some((child) => matched.has(child))) matched.add(region.slug)
  }
  return DISCOVER_REGIONS.filter((region) => matched.has(region.slug)).map((region) => region.slug)
}

export function experienceInDiscoverRegion(item: DiscoverPlaceFields, regionOrSlug: string): boolean {
  const region = discoverRegionBySlug(regionOrSlug)
  if (!region) return false
  return curatedRegionsForExperience(item).includes(region.slug)
}
