import { formatPriceRange } from '@/lib/costing/currency'
import {
  budgetVerdict,
  defaultNights,
  quickEstimate,
  type SavedItemCostSource,
  type StoredScenarioLike,
} from '@/lib/costing/saved-item'
import type { CostEstimate } from '@/lib/costing/types'
import type { Verdict } from '@/lib/discover/types'
import type { TravelProfile } from '@/lib/travel-profile'

/** Which results to show once a budget is set. */
export type BudgetBucket = 'all' | 'fits' | 'close' | 'unpriced' | 'over'

export interface SavedCostFilters {
  /** Whole pounds in pence. Null means no budget has been set. */
  budgetPence: number | null
  bucket: BudgetBucket
  stay: 'any' | 'day' | 'overnight'
  maxMiles: number | null
  maxMinutes: number | null
}

export const NO_COST_FILTERS: SavedCostFilters = {
  budgetPence: null,
  bucket: 'all',
  stay: 'any',
  maxMiles: null,
  maxMinutes: null,
}

export interface SavedItemPrice {
  estimate: CostEstimate
  roadMiles: number | null
  driveMinutes: number | null
  nights: number
  verdict: Verdict
  /** Short text for the card. Never a bare zero for something nobody has priced. */
  label: string
  /** Where the figures came from. A saved estimate is the person's own. */
  basis: 'saved' | 'experience' | 'profile'
}

export function priceLabel(estimate: CostEstimate): string {
  if (estimate.complete && estimate.totalLowPence != null && estimate.totalHighPence != null) {
    return formatPriceRange(estimate.totalLowPence, estimate.totalHighPence)
  }
  return 'Estimate my visit'
}

export function priceSavedItem(
  item: SavedItemCostSource,
  profile: TravelProfile | null,
  scenario: StoredScenarioLike | null,
  budgetPence: number | null
): SavedItemPrice {
  const quick = quickEstimate(item, profile, scenario)
  const nights =
    scenario?.inputs?.nights ?? defaultNights(item.experience_kind, item.canonicalBaseline?.defaultNights)
  return {
    estimate: quick.estimate,
    roadMiles: quick.roadMiles,
    driveMinutes: quick.driveMinutes,
    nights,
    verdict: budgetVerdict(quick.estimate, budgetPence).verdict,
    label: priceLabel(quick.estimate),
    basis: quick.basis,
  }
}

export function bucketOf(verdict: Verdict): Exclude<BudgetBucket, 'all'> | null {
  switch (verdict) {
    case 'fits':
      return 'fits'
    case 'borderline':
      return 'close'
    case 'might_fit':
      return 'unpriced'
    case 'over':
      return 'over'
    default:
      return null
  }
}

export interface FilterOutcome<T> {
  items: T[]
  counts: Record<Exclude<BudgetBucket, 'all'>, number>
  /** Places left out of a distance or time filter because they have no location. */
  withoutDistance: number
}

/**
 * Narrow saved places by budget, overnight, distance and journey time.
 * A place with no price is never counted as within budget.
 * A place with no location is left out of distance and time filters, and counted so we can say so.
 */
export function applyCostFilters<T>(
  items: T[],
  priceFor: (item: T) => SavedItemPrice,
  filters: SavedCostFilters
): FilterOutcome<T> {
  const counts = { fits: 0, close: 0, unpriced: 0, over: 0 }
  let withoutDistance = 0
  const kept: T[] = []

  for (const item of items) {
    const price = priceFor(item)

    if (filters.stay === 'day' && price.nights > 0) continue
    if (filters.stay === 'overnight' && price.nights === 0) continue

    if (filters.maxMiles != null || filters.maxMinutes != null) {
      if (price.roadMiles == null || price.driveMinutes == null) {
        withoutDistance += 1
        continue
      }
      if (filters.maxMiles != null && price.roadMiles > filters.maxMiles) continue
      if (filters.maxMinutes != null && price.driveMinutes > filters.maxMinutes) continue
    }

    const bucket = filters.budgetPence != null ? bucketOf(price.verdict) : null
    if (bucket) counts[bucket] += 1
    if (filters.budgetPence != null && filters.bucket !== 'all' && bucket !== filters.bucket) continue

    kept.push(item)
  }

  return { items: kept, counts, withoutDistance }
}

export function filtersActive(filters: SavedCostFilters): boolean {
  return (
    filters.budgetPence != null ||
    filters.stay !== 'any' ||
    filters.maxMiles != null ||
    filters.maxMinutes != null
  )
}
