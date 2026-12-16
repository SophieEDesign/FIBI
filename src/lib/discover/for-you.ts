/**
 * Deterministic For You ranking from saves, trips, and travel profile.
 * Falls back to featured catalogue when signals are thin (cold start).
 */

import { listPublishedCatalogueItems } from '@/lib/experiences/repository'
import type { CatalogueItem } from '@/lib/discover/types'
import type { SupabaseClient } from '@supabase/supabase-js'

export const FOR_YOU_SIGNAL_THRESHOLD = 2

export interface ForYouSignals {
  categories: Map<string, number>
  tags: Map<string, number>
  cities: Map<string, number>
  regions: Map<string, number>
  savedExperienceIds: Set<string>
  signalCount: number
}

export interface ForYouFeed {
  personalised: boolean
  items: CatalogueItem[]
  reason: string
}

function bump(map: Map<string, number>, key: string | null | undefined, weight = 1) {
  if (!key?.trim()) return
  const k = key.trim().toLowerCase()
  map.set(k, (map.get(k) ?? 0) + weight)
}

export async function loadForYouSignals(
  supabase: SupabaseClient,
  userId: string
): Promise<ForYouSignals> {
  const categories = new Map<string, number>()
  const tags = new Map<string, number>()
  const cities = new Map<string, number>()
  const regions = new Map<string, number>()
  const savedExperienceIds = new Set<string>()

  const [{ data: saved }, { data: trips }, { data: profile }] = await Promise.all([
    supabase
      .from('saved_items')
      .select('experience_id, experience_kind, category, place_name, location_city, itinerary_id')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(80),
    supabase
      .from('itineraries')
      .select('id, name')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('travel_profiles')
      .select('origin_town, origin_country')
      .eq('user_id', userId)
      .eq('is_default', true)
      .maybeSingle(),
  ])

  for (const row of saved || []) {
    if (row.experience_id) savedExperienceIds.add(row.experience_id)
    bump(categories, row.experience_kind, 2)
    bump(categories, row.category, 1)
    bump(cities, row.location_city, 2)
  }

  for (const trip of trips || []) {
    // Trip names often include a place ("Cornwall weekend") — use as a soft region signal.
    bump(regions, trip.name, 1)
  }

  // Cities from places already on trips weigh more.
  for (const row of saved || []) {
    if (row.itinerary_id) bump(cities, row.location_city, 2)
  }

  if (profile?.origin_town) bump(cities, profile.origin_town, 1)

  const signalCount =
    savedExperienceIds.size +
    (saved?.length ?? 0) +
    (trips?.length ?? 0) +
    (profile?.origin_town ? 1 : 0)

  return { categories, tags, cities, regions, savedExperienceIds, signalCount }
}

export function scoreCatalogueItem(item: CatalogueItem, signals: ForYouSignals): number {
  if (signals.savedExperienceIds.has(item.id)) return -1 // already saved — demote
  let score = item.featured ? 5 : 0
  score += (signals.categories.get(item.category) ?? 0) * 3
  const where = `${item.where}`.toLowerCase()
  for (const [city, weight] of signals.cities) {
    if (where.includes(city)) score += weight * 4
  }
  for (const [region, weight] of signals.regions) {
    if (where.includes(region) || item.title.toLowerCase().includes(region)) score += weight * 2
  }
  return score
}

export async function buildForYouFeed(
  supabase: SupabaseClient | null,
  userId: string | null
): Promise<ForYouFeed> {
  const catalogue = await listPublishedCatalogueItems()

  if (!supabase || !userId) {
    const cold = catalogue.filter((i) => i.featured).slice(0, 6)
    const fill = catalogue.filter((i) => !cold.some((c) => c.id === i.id)).slice(0, 6 - cold.length)
    return {
      personalised: false,
      items: [...cold, ...fill].slice(0, 6),
      reason: 'Editorial picks while you explore.',
    }
  }

  const signals = await loadForYouSignals(supabase, userId)
  if (signals.signalCount < FOR_YOU_SIGNAL_THRESHOLD) {
    const cold = catalogue.filter((i) => i.featured).slice(0, 6)
    const fill = catalogue.filter((i) => !cold.some((c) => c.id === i.id)).slice(0, 6 - cold.length)
    return {
      personalised: false,
      items: [...cold, ...fill].slice(0, 6),
      reason: 'A calm shortlist to get you started. Save a few places and this gets sharper.',
    }
  }

  const ranked = [...catalogue]
    .map((item) => ({ item, score: scoreCatalogueItem(item, signals) }))
    .filter((r) => r.score >= 0)
    .sort((a, b) => b.score - a.score || (b.item.featured ? 1 : 0) - (a.item.featured ? 1 : 0))
    .slice(0, 8)
    .map((r) => r.item)

  if (ranked.length === 0) {
    return {
      personalised: false,
      items: catalogue.slice(0, 6),
      reason: 'Ready-made inspiration while we learn what you love.',
    }
  }

  return {
    personalised: true,
    items: ranked,
    reason: 'Chosen from what you have saved and where you are planning.',
  }
}
