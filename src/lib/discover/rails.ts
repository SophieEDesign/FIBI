import type { DiscoverResult } from '@/lib/discover/types'

const KIDS_HINT =
  /\b(kids?|family|families|children|child|theme park|zoo|aquarium|studio tour)\b/i

const OVERNIGHT_CATEGORIES = new Set([
  'weekend_break',
  'holiday',
  'experience',
  'places_to_stay',
])

/** Prefer featured, then fill from the rest without repeating ids. */
export function pickFeaturedThenRest(results: DiscoverResult[], limit: number): DiscoverResult[] {
  const featured = results.filter((r) => r.item.featured)
  const rest = results.filter((r) => !r.item.featured)
  return [...featured, ...rest].slice(0, limit)
}

/** Recently published first (featured still floats via caller order when needed). */
export function pickRecentlyAdded(results: DiscoverResult[], limit: number): DiscoverResult[] {
  return [...results]
    .sort((a, b) => {
      const aFeat = a.item.featured ? 1 : 0
      const bFeat = b.item.featured ? 1 : 0
      if (bFeat !== aFeat) return bFeat - aFeat
      return 0
    })
    .slice(0, limit)
}

export function pickFibiPicks(results: DiscoverResult[], limit = 6): DiscoverResult[] {
  return pickFeaturedThenRest(results, limit)
}

export function pickNearOrPopular(results: DiscoverResult[], located: boolean, limit = 6): DiscoverResult[] {
  if (located) {
    return [...results]
      .sort((a, b) => (a.distance?.roadMiles ?? 9999) - (b.distance?.roadMiles ?? 9999))
      .slice(0, limit)
  }
  const dayFriendly = results.filter((r) =>
    ['day_out', 'attraction', 'activity', 'restaurant'].includes(r.item.category)
  )
  const pool = dayFriendly.length >= 3 ? dayFriendly : results
  return pickFeaturedThenRest(pool, limit)
}

export function pickWorthTheJourney(results: DiscoverResult[], limit = 6): DiscoverResult[] {
  const overnight = results.filter(
    (r) =>
      r.item.nights > 0 ||
      OVERNIGHT_CATEGORIES.has(r.item.category) ||
      r.item.stayPencePerNight != null
  )
  const pool = overnight.length > 0 ? overnight : results
  return pickFeaturedThenRest(pool, limit)
}

export function pickForKids(results: DiscoverResult[], limit = 6): DiscoverResult[] {
  const hinted = results.filter((r) =>
    KIDS_HINT.test(`${r.item.title} ${r.item.summary} ${r.item.priceNote}`)
  )
  if (hinted.length > 0) return pickFeaturedThenRest(hinted, limit)
  const fallback = results.filter((r) => r.item.category === 'attraction' || r.item.category === 'day_out')
  return pickFeaturedThenRest(fallback.length > 0 ? fallback : results, limit)
}

export function pickFreeThings(results: DiscoverResult[], limit = 6): DiscoverResult[] {
  return results.filter((r) => r.item.adultTicketPence === 0).slice(0, limit)
}

export function pickFoodDrink(results: DiscoverResult[], limit = 6): DiscoverResult[] {
  return results.filter((r) => r.item.category === 'restaurant').slice(0, limit)
}

export function pickPlacesToStay(results: DiscoverResult[], limit = 6): DiscoverResult[] {
  const stays = results.filter(
    (r) =>
      r.item.category === 'places_to_stay' ||
      r.item.nights > 0 ||
      r.item.stayPencePerNight != null
  )
  return pickFeaturedThenRest(stays.length > 0 ? stays : [], limit)
}

export function pickEvents(results: DiscoverResult[], limit = 6): DiscoverResult[] {
  return results
    .filter((r) => ['festival', 'event', 'concert', 'sport'].includes(r.item.category))
    .slice(0, limit)
}

/** Deduplicate rails so the same experience is not the hero of every section. */
export function withoutIds(results: DiscoverResult[], used: Set<string>): DiscoverResult[] {
  return results.filter((r) => !used.has(r.item.id))
}

export function markUsed(used: Set<string>, results: DiscoverResult[]): void {
  for (const r of results) used.add(r.item.id)
}
