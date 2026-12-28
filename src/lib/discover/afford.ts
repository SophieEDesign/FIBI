import { matchesSeason } from '@/lib/discover/seasons'
import { calculateCost } from '@/lib/costing/calculate'
import { estimateRoad } from '@/lib/costing/distance'
import type { CostEstimateInput, LineKey, PriceStatus, TransportMode } from '@/lib/costing/types'
import { CATALOGUE } from '@/lib/discover/catalogue'
import {
  isAdultsOnlyExperience,
  isFamilyExperience,
  isFreeExperience,
  matchesPlace,
} from '@/lib/discover/quick-filters'
import {
  CATEGORY_LABELS,
  type CatalogueItem,
  type DiscoverQuery,
  type DiscoverResponse,
  type DiscoverResult,
  type DistanceInfo,
  type ExperienceCategory,
  type ModeEstimate,
  type Verdict,
  type VehicleInput,
} from '@/lib/discover/types'

/** Extra words people type that should still land on a category or stay type. */
const CATEGORY_SEARCH_WORDS: Record<ExperienceCategory, string> = {
  day_out: 'days out day trip day trips',
  attraction: 'attractions sights',
  restaurant: 'food drink restaurants café cafe dining',
  activity: 'activities adventure adventures',
  event: 'events',
  festival: 'festivals',
  concert: 'concerts gigs music',
  sport: 'sports match matches',
  weekend_break: 'weekend weekends getaway getaways break breaks overnight',
  holiday: 'holidays cottage cottages',
  experience: 'experiences',
  places_to_stay: 'hotel hotels stay stays accommodation lodging place to stay places to stay',
}

function searchHaystack(item: CatalogueItem): string {
  const stayWords = item.nights > 0 ? 'overnight stay getaway getaways weekend' : 'day trip days out'
  return [
    item.title,
    item.where,
    item.summary,
    item.description ?? '',
    CATEGORY_LABELS[item.category],
    CATEGORY_SEARCH_WORDS[item.category],
    stayWords,
  ]
    .join(' ')
    .toLowerCase()
}

/** Soft plural trim so "festivals" still finds "festival". */
function searchTokens(raw: string): string[] {
  return raw
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2)
    .map((token) => (token.length > 3 && token.endsWith('s') ? token.slice(0, -1) : token))
}

/** True when every search word appears somewhere in the experience text or category. */
export function matchesTextQuery(item: CatalogueItem, textQuery: string): boolean {
  const needle = textQuery.trim().toLowerCase()
  if (!needle) return true
  const haystack = searchHaystack(item)
  if (haystack.includes(needle)) return true
  const tokens = searchTokens(needle)
  if (tokens.length === 0) return true
  return tokens.every((token) => haystack.includes(token))
}

/**
 * Assumptions used when a visitor has not told us otherwise.
 * They are always shown to the user and can be changed in the cost calculator.
 */
export const DEFAULT_VEHICLE: VehicleInput = {
  fuelType: 'petrol',
  imperialMpg: 40,
  fuelPricePencePerLitre: 140,
}

/** Typical off-peak rail return, pence per mile, one way distance counted twice. An estimate, not a fare. */
export const TRAIN_PENCE_PER_MILE = 20
/** One room for up to four people. */
export const PEOPLE_PER_ROOM = 4
/** School summer holidays push accommodation up. Applied to stays only, and shown as an assumption. */
export function seasonMultiplier(month: number | null): number {
  if (month === 7 || month === 8) return 1.3
  if (month === 12) return 1.1
  return 1
}

const ESTIMATED: Partial<Record<LineKey, PriceStatus>> = {
  travel: 'estimated',
  parking: 'estimated',
  tickets: 'estimated',
  food: 'estimated',
  accommodation: 'estimated',
  extras: 'estimated',
}

export function partyRooms(partySize: number): number {
  return Math.max(1, Math.ceil(partySize / PEOPLE_PER_ROOM))
}

/** Build the engine input for one catalogue item and one way of travelling. */
export function buildInput(
  item: CatalogueItem,
  query: Pick<DiscoverQuery, 'adults' | 'childAges' | 'vehicle' | 'month'>,
  mode: TransportMode,
  distance: DistanceInfo | null
): CostEstimateInput {
  const vehicle = query.vehicle ?? DEFAULT_VEHICLE
  const partySize = query.adults + query.childAges.length
  const multiplier = seasonMultiplier(query.month)
  const isCar = mode === 'car'
  const roadMiles = distance?.roadMiles ?? null

  return {
    party: { adults: query.adults, childAges: query.childAges },
    nights: item.nights,
    transport: mode,
    distanceIsReturn: false,
    distanceMiles: isCar ? roadMiles : null,
    routeSource: isCar && roadMiles != null ? 'estimated_road' : 'manual',
    fuelType: vehicle.fuelType,
    imperialMpg: vehicle.imperialMpg,
    kwhPer100km: null,
    fuelPricePencePerLitre: vehicle.fuelPricePencePerLitre,
    electricityPricePencePerKwh: null,
    vehicles: 1,
    adultFarePence: !isCar && roadMiles != null ? Math.round(roadMiles * 2 * TRAIN_PENCE_PER_MILE) : null,
    childFarePence: !isCar && roadMiles != null ? Math.round((roadMiles * 2 * TRAIN_PENCE_PER_MILE) / 2) : null,
    transfersPence: null,
    extraSpendPence: item.extraSpendPence ?? null,
    ageRules: item.ageRules,
    parkingPence: isCar ? item.parkingPence : null,
    tollsPence: null,
    adultTicketPence: item.adultTicketPence,
    childTicketPence: item.childTicketPence,
    foodMode: 'allowance',
    foodPencePerPersonPerDay: item.foodPencePerPersonPerDay,
    foodGroupTotalPence: null,
    rooms: item.nights > 0 ? partyRooms(partySize) : null,
    accommodationPencePerNight:
      item.nights > 0 && item.stayPencePerNight != null ? Math.round(item.stayPencePerNight * multiplier) : null,
    fieldStatus: ESTIMATED,
  }
}

function distanceFor(item: CatalogueItem, query: DiscoverQuery): DistanceInfo | null {
  if (!query.origin || !item.roadEstimateReliable) return null
  const road = estimateRoad(query.origin, { lat: item.lat, lng: item.lng })
  return {
    straightMiles: road.straightMiles,
    roadMiles: road.roadMiles,
    driveMinutes: road.driveMinutesOneWay,
  }
}

/** Rail is only offered for journeys of a sensible length. */
function modeAllowed(mode: TransportMode, distance: DistanceInfo | null): boolean {
  if (mode !== 'train') return true
  if (!distance) return false
  return distance.roadMiles >= 5 && distance.roadMiles <= 500
}

export function judge(
  estimate: ModeEstimate['estimate'],
  extraUnknown: string[],
  budgetPence: number | null
): Verdict {
  if (budgetPence == null) return 'no_budget'
  // A known part that already beats the budget is over, even if other lines are missing.
  if (estimate.knownLowPence > budgetPence) return 'over'
  if (!estimate.complete || extraUnknown.length > 0) return 'might_fit'
  if (estimate.totalLowPence! > budgetPence) return 'over'
  if (estimate.totalHighPence! <= budgetPence) return 'fits'
  return 'borderline'
}

export function priceItem(item: CatalogueItem, query: DiscoverQuery): DiscoverResult {
  const distance = distanceFor(item, query)
  const modes = item.transport.filter((mode) => modeAllowed(mode, distance))
  const usable: TransportMode[] = modes.length > 0 ? modes : [item.transport[0]]

  const options: ModeEstimate[] = usable.map((mode) => {
    const input = buildInput(item, query, mode, distance)
    return { mode, input, estimate: calculateCost(input) }
  })

  // Cheapest complete option first. An incomplete one never beats a complete one.
  const rank = (o: ModeEstimate) => (o.estimate.complete ? (o.estimate.totalHighPence ?? Infinity) : Infinity)
  options.sort((a, b) => rank(a) - rank(b))
  const [best, ...alternatives] = options

  const extraUnknown = item.extraUnknown ?? []
  const missing = [
    ...best.estimate.missing.filter((m) => item.roadEstimateReliable || m !== 'Return distance'),
    ...(item.roadEstimateReliable ? [] : ['Road distance']),
    ...extraUnknown,
  ]
  const notes: string[] = []
  if (!item.roadEstimateReliable) notes.push('Road distance and crossing are not priced yet.')
  if (item.nights === 0 && distance && distance.driveMinutes > 240 && best.mode === 'car') {
    notes.push('A long day: about 4 hours or more each way. A night away may suit you better.')
  }
  if (query.month != null && seasonMultiplier(query.month) > 1 && item.nights > 0) {
    notes.push('Stays cost more in school holidays, so the room price is raised.')
  }

  return {
    item,
    distance,
    best,
    alternatives,
    verdict: judge(best.estimate, extraUnknown, query.budgetPence),
    missing,
    notes,
  }
}

function monthInSpan(month: number, startMonth: number, endMonth: number): boolean {
  if (startMonth <= endMonth) return month >= startMonth && month <= endMonth
  return month >= startMonth || month <= endMonth
}

export function availableInMonth(item: CatalogueItem, month: number | null): boolean {
  if (month == null) return true
  if (item.occurrences && item.occurrences.length > 0) {
    const active = item.occurrences.filter((o) => o.status !== 'cancelled')
    if (active.length > 0) {
      return active.some((occ) => {
        const s = new Date(occ.start_date).getUTCMonth() + 1
        const e = occ.end_date ? new Date(occ.end_date).getUTCMonth() + 1 : s
        return monthInSpan(month, s, e)
      })
    }
  }
  if (item.schedule.type === 'permanent') return true
  if (item.schedule.type === 'recurring') return item.schedule.months.length === 0 || item.schedule.months.includes(month)
  const start = new Date(item.schedule.start).getUTCMonth() + 1
  const end = item.schedule.end ? new Date(item.schedule.end).getUTCMonth() + 1 : start
  return monthInSpan(month, start, end)
}

const VERDICT_ORDER: Record<Verdict, number> = { fits: 0, borderline: 1, no_budget: 2, might_fit: 3, over: 4 }

/** Pure search over the catalogue. The caller has already located the starting point. */
export function discover(query: DiscoverQuery, catalogue: CatalogueItem[] = CATALOGUE): DiscoverResponse {
  let hiddenByDate = 0
  const results: DiscoverResult[] = []

  const needle = query.textQuery?.trim() || null

  for (const item of catalogue) {
    if (query.categories.length > 0 && !query.categories.includes(item.category)) continue
    if (query.stay === 'day' && item.nights > 0) continue
    if (query.stay === 'overnight' && item.nights === 0) continue
    if (query.free && !isFreeExperience(item)) continue
    if (query.family && !isFamilyExperience(item)) continue
    if (query.adultsOnly && !isAdultsOnlyExperience(item)) continue
    if (query.place && !matchesPlace(item, query.place)) continue
    if (query.season && !matchesSeason(item, query.season)) continue
    if (!availableInMonth(item, query.month)) {
      hiddenByDate += 1
      continue
    }
    if (needle && !matchesTextQuery(item, needle)) continue

    const result = priceItem(item, query)
    if (query.maxMiles != null && result.distance && result.distance.roadMiles > query.maxMiles) continue
    if (query.maxMinutes != null && result.distance && result.distance.driveMinutes > query.maxMinutes) continue
    results.push(result)
  }

  results.sort((a, b) => {
    if (query.budgetPence != null) {
      const byVerdict = VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict]
      if (byVerdict !== 0) return byVerdict
      const aHigh = a.best.estimate.totalHighPence ?? a.best.estimate.knownHighPence
      const bHigh = b.best.estimate.totalHighPence ?? b.best.estimate.knownHighPence
      return aHigh - bHigh
    }
    const featured = Number(Boolean(b.item.featured)) - Number(Boolean(a.item.featured))
    if (featured !== 0) return featured
    return a.item.title.localeCompare(b.item.title)
  })

  return {
    query: {
      originLabel: query.originLabel,
      originSource: query.originSource,
      adults: query.adults,
      childAges: query.childAges,
      budgetPence: query.budgetPence,
      month: query.month,
    },
    located: query.origin != null,
    results,
    hiddenByDate,
  }
}
