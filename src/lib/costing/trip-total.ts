import { formatPriceRange } from '@/lib/costing/currency'
import type { TripExpenseLine } from '@/lib/costing/trip-expenses'
import type { Confidence, CostEstimate, LineKey, PriceStatus } from '@/lib/costing/types'

/**
 * Trip totals.
 *
 * A trip is several saved places. Adding their totals together would charge the same
 * journey twice, so each cost line is combined by what it really is:
 *
 * - travel, parking, tolls and food are counted once per outing. An outing is one day,
 *   or the whole trip when it includes a night away (one return journey).
 *   Where places disagree, the highest figure is used, so the total is not too low.
 * - accommodation is counted once for the trip (one stay), using the highest figure.
 * - tickets, transfers and extras are different for every place, so they are added up.
 * - trip-level lines (flights, travel between places) are always added on top.
 *
 * Nothing unknown is counted as zero. If a line is unknown the total is not given,
 * and only the part that is known is returned, labelled as such.
 */

export interface TripPlace {
  id: string
  title?: string | null
  /** Null when nothing could be worked out for the place. */
  estimate: CostEstimate | null
  /** Nights away for this place. Zero for a day out. */
  nights?: number | null
  /** The day it is planned for (YYYY-MM-DD), if there is one. */
  day?: string | null
}

export interface TripTotal {
  placeCount: number
  pricedPlaceCount: number
  /** Places with a missing figure of their own (a ticket price, for example). */
  unpricedPlaceIds: string[]
  /** Shared lines nobody has priced, for example "Travel". */
  missingShared: string[]
  /** Travel-between legs that still need a price (fromId:toId keys). */
  unpricedTravelLegKeys: string[]
  /** How many trip-level expense lines (manual + travel legs) are in the total. */
  tripExpenseCount: number
  complete: boolean
  totalLowPence: number | null
  totalHighPence: number | null
  /** Only lines that are known. Label as "so far" when the total is not complete. */
  knownLowPence: number
  knownHighPence: number
  perPersonLowPence: number | null
  perPersonHighPence: number | null
  partySize: number
  statuses: PriceStatus[]
  confidence: Confidence
  assumptions: string[]
  /** Known amounts by cost line, as counted in the total. */
  breakdown: Partial<Record<LineKey | 'expenses', { lowPence: number; highPence: number }>>
}

export interface TripTotalOptions {
  /** Flights and other trip-wide lines, plus priced travel between places. */
  expenses?: TripExpenseLine[]
  /**
   * Expected travel-between legs for this trip (fromId:toId).
   * Unpriced legs keep the trip incomplete when places are otherwise ready.
   */
  travelLegKeys?: string[]
}

interface Folded {
  low: number
  high: number
  complete: boolean
  optional: boolean
  status: PriceStatus
}

const SHARED_PER_OUTING: LineKey[] = ['travel', 'parking', 'tolls', 'food']
const SHARED_PER_TRIP: LineKey[] = ['accommodation']
const SUMMED: LineKey[] = ['tickets', 'transfers', 'extras']

const STATUS_RANK: Record<PriceStatus, number> = { live: 0, manual: 1, calculated: 2, estimated: 3, unknown: 4 }

function worseStatus(a: PriceStatus, b: PriceStatus): PriceStatus {
  return STATUS_RANK[a] >= STATUS_RANK[b] ? a : b
}

/** One entry per line key for a single place. */
function fold(estimate: CostEstimate): Map<LineKey, Folded> {
  const out = new Map<LineKey, Folded>()
  for (const line of estimate.lines) {
    const known = line.complete && line.lowPence != null && line.highPence != null
    const prior = out.get(line.key)
    if (!prior) {
      out.set(line.key, {
        low: known ? (line.lowPence as number) : 0,
        high: known ? (line.highPence as number) : 0,
        complete: known,
        optional: line.optional,
        status: line.status,
      })
    } else {
      prior.low += known ? (line.lowPence as number) : 0
      prior.high += known ? (line.highPence as number) : 0
      prior.complete = prior.complete && known
      prior.optional = prior.optional && line.optional
      prior.status = worseStatus(prior.status, line.status)
    }
  }
  return out
}

const LABELS: Record<LineKey, string> = {
  travel: 'Travel',
  parking: 'Parking',
  tolls: 'Tolls and crossings',
  transfers: 'Transfers',
  tickets: 'Tickets',
  food: 'Food',
  accommodation: 'Stay',
  extras: 'Extras',
}

export function tripTotal(places: TripPlace[], options: TripTotalOptions = {}): TripTotal {
  const expenses = options.expenses ?? []
  const travelLegKeys = options.travelLegKeys ?? []
  const assumptions: string[] = []
  const statuses = new Set<PriceStatus>()
  const unpricedPlaceIds = new Set<string>()
  const missingShared = new Set<string>()
  const unpricedTravelLegKeys: string[] = []

  let knownLow = 0
  let knownHigh = 0
  let partySize = 0
  let blocked = false

  const withEstimate = places.filter((p) => p.estimate != null)
  for (const place of places) {
    if (!place.estimate) {
      unpricedPlaceIds.add(place.id)
      blocked = true
    }
  }

  const overnight = places.some((p) => (p.nights ?? 0) > 0)
  const datedDays = new Set(places.map((p) => p.day).filter(Boolean))
  /** Multi-day plans with dates: share travel/food/parking per day, not once for the whole trip. */
  const multiDayPlan = overnight && datedDays.size > 1
  const staysWithNights = places.filter((p) => (p.nights ?? 0) > 0)
  /**
   * Separate stays when overnight places are planned on different days,
   * or when more than one overnight place has an explicit day assignment.
   * Same undated overnight outing still shares one stay (highest figure)
   * so a day-out + stay on an unplanned board is not double-counted.
   */
  const stayDayKeys = new Set(
    staysWithNights.map((p) => p.day ?? 'undated-stay')
  )
  const datedStayCount = staysWithNights.filter((p) => Boolean(p.day)).length
  const multipleStays = stayDayKeys.size > 1 || datedStayCount > 1
  const folded = withEstimate.map((place) => ({ place, lines: fold(place.estimate as CostEstimate) }))
  for (const { place } of folded) partySize = Math.max(partySize, (place.estimate as CostEstimate).partySize)

  const breakdown: TripTotal['breakdown'] = {}
  const addToBreakdown = (key: LineKey | 'expenses', low: number, high: number) => {
    const prior = breakdown[key] ?? { lowPence: 0, highPence: 0 }
    breakdown[key] = { lowPence: prior.lowPence + low, highPence: prior.highPence + high }
  }

  const count = (key: LineKey, f: Folded) => {
    knownLow += f.low
    knownHigh += f.high
    statuses.add(f.status)
    if (f.high > 0 || !f.optional) addToBreakdown(key, f.low, f.high)
  }

  // Added up: every place has its own.
  for (const key of SUMMED) {
    for (const { place, lines } of folded) {
      const f = lines.get(key)
      if (!f) continue
      if (f.complete) count(key, f)
      else if (!f.optional) {
        unpricedPlaceIds.add(place.id)
        blocked = true
      }
    }
  }

  // Shared per outing: take the highest known figure for each group.
  const outingKey = (place: TripPlace) => {
    if (multiDayPlan) return place.day ?? `undated-${place.id}`
    if (overnight) return 'trip'
    return place.day ?? 'undated'
  }
  const shareGroups = (
    keys: LineKey[],
    groupOf: (p: TripPlace) => string,
    mode: 'max' | 'sum' = 'max'
  ) => {
    for (const key of keys) {
      const groups = new Map<string, Folded[]>()
      for (const { place, lines } of folded) {
        const f = lines.get(key)
        if (!f) continue
        const g = groupOf(place)
        groups.set(g, [...(groups.get(g) ?? []), f])
      }
      for (const members of groups.values()) {
        const known = members.filter((m) => m.complete)
        if (known.length > 0) {
          if (mode === 'sum') {
            for (const m of known) count(key, m)
          } else {
            count(key, known.reduce((best, m) => (m.high > best.high || (m.high === best.high && m.low > best.low) ? m : best)))
          }
        } else if (members.some((m) => !m.optional)) {
          missingShared.add(LABELS[key])
          blocked = true
        }
      }
    }
  }
  shareGroups(SHARED_PER_OUTING, outingKey, 'max')
  if (multipleStays) {
    // Each overnight place keeps its own stay line.
    shareGroups(SHARED_PER_TRIP, (p) => p.id, 'sum')
  } else {
    shareGroups(SHARED_PER_TRIP, () => 'trip', 'max')
  }

  // Trip-level lines: always add when priced. Unpriced travel legs are listed, not forced.
  const pricedTravelKeys = new Set<string>()
  for (const line of expenses) {
    knownLow += line.amountLowPence
    knownHigh += line.amountHighPence
    statuses.add('manual')
    addToBreakdown('expenses', line.amountLowPence, line.amountHighPence)
    if (line.kind === 'travel_leg' && line.fromSavedItemId && line.toSavedItemId) {
      pricedTravelKeys.add(`${line.fromSavedItemId}:${line.toSavedItemId}`)
    }
  }
  for (const key of travelLegKeys) {
    if (!pricedTravelKeys.has(key)) unpricedTravelLegKeys.push(key)
  }

  const pricedPlaces = places.length - unpricedPlaceIds.size
  const complete = places.length > 0 && !blocked

  if (places.length > 1) {
    assumptions.push(
      multiDayPlan
        ? 'The journey from home, parking and food are counted once for each planned day.'
        : overnight
          ? 'The journey from home, parking and food are counted once for the whole trip, not once for every place.'
          : 'The journey from home, parking and food are counted once for each day, not once for every place.'
    )
    assumptions.push('Where places give different figures for a shared cost on the same day, the higher one is used.')
    if (multipleStays) assumptions.push('Each overnight place keeps its own stay estimate.')
    else if (overnight) assumptions.push('A stay is counted once for the trip.')
    assumptions.push('Tickets, transfers and extras are added up for every place.')
  }
  if (travelLegKeys.length > 0) {
    assumptions.push('Travel between places is added separately when you price each leg.')
  }
  if (expenses.some((e) => e.kind === 'manual')) {
    assumptions.push('Flights and other trip costs you add are included in full.')
  }

  const confidence: Confidence = !complete
    ? 'incomplete'
    : [...statuses].every((s) => s === 'calculated' || s === 'manual' || s === 'live')
      ? 'exact'
      : 'estimated'

  return {
    placeCount: places.length,
    pricedPlaceCount: pricedPlaces,
    unpricedPlaceIds: [...unpricedPlaceIds],
    missingShared: [...missingShared],
    unpricedTravelLegKeys,
    tripExpenseCount: expenses.length,
    complete,
    totalLowPence: complete ? knownLow : null,
    totalHighPence: complete ? knownHigh : null,
    knownLowPence: knownLow,
    knownHighPence: knownHigh,
    perPersonLowPence: complete && partySize > 0 ? Math.round(knownLow / partySize) : null,
    perPersonHighPence: complete && partySize > 0 ? Math.round(knownHigh / partySize) : null,
    partySize,
    statuses: [...statuses],
    confidence,
    assumptions,
    breakdown,
  }
}

/** Short text for a trip card. Never a total when something is missing. */
export function tripTotalLabel(total: TripTotal): string {
  if (total.placeCount === 0) return 'No places yet'
  if (total.complete && total.totalLowPence != null && total.totalHighPence != null) {
    return formatPriceRange(total.totalLowPence, total.totalHighPence)
  }
  if (total.knownHighPence > 0) {
    return `${formatPriceRange(total.knownLowPence, total.knownHighPence)} priced so far`
  }
  return 'Not priced yet'
}

/** One plain sentence about what is missing, or null when nothing is. */
export function tripTotalNote(total: TripTotal): string | null {
  if (total.complete || total.placeCount === 0) return null
  const parts: string[] = []
  const n = total.unpricedPlaceIds.length
  if (n > 0) parts.push(`${n} ${n === 1 ? 'place needs' : 'places need'} a price`)
  if (total.missingShared.length > 0) parts.push(`${total.missingShared.join(', ').toLowerCase()} not priced yet`)
  return parts.length > 0 ? `${parts.join('. ')}.`.replace(/^./, (c) => c.toUpperCase()) : null
}

/** Soft hint when place costs are ready but journeys between places are not. */
export function tripTravelLegNote(total: TripTotal): string | null {
  if (total.unpricedTravelLegKeys.length === 0) return null
  if (total.unpricedPlaceIds.length > 0 || total.missingShared.length > 0) return null
  const n = total.unpricedTravelLegKeys.length
  return n === 1
    ? 'You can also add the journey between places.'
    : `You can also add the ${n} journeys between places.`
}
