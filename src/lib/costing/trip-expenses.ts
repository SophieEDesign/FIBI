import { ESTIMATE_SPREAD, ROAD_ESTIMATE_SPREAD } from '@/lib/costing/calculate'
import { estimateRoad } from '@/lib/costing/distance'
import { evCostPence, fuelCostPence } from '@/lib/costing/fuel'
import type { TravelProfile } from '@/lib/travel-profile'
import type { SavedItem } from '@/types/database'

export type TripExpenseKind = 'manual' | 'travel_leg'

export type TripExpenseCategory =
  | 'flight'
  | 'train'
  | 'coach'
  | 'ferry'
  | 'car'
  | 'parking'
  | 'food'
  | 'insurance'
  | 'other'

export interface TripExpenseLine {
  id: string
  itineraryId: string
  kind: TripExpenseKind
  category: TripExpenseCategory
  label: string
  amountLowPence: number
  amountHighPence: number
  fromSavedItemId?: string | null
  toSavedItemId?: string | null
  note?: string | null
}

export interface TripTravelLeg {
  key: string
  fromId: string
  toId: string
  fromTitle: string
  toTitle: string
  /** Suggested fuel range when both places have a location and the profile can price a car trip. */
  suggestedLowPence: number | null
  suggestedHighPence: number | null
  suggestedNote: string | null
  /** Existing saved line for this leg, if any. */
  expense: TripExpenseLine | null
}

export const TRIP_EXPENSE_CATEGORIES: { value: TripExpenseCategory; label: string }[] = [
  { value: 'flight', label: 'Flights' },
  { value: 'train', label: 'Train' },
  { value: 'coach', label: 'Coach' },
  { value: 'ferry', label: 'Ferry' },
  { value: 'car', label: 'Car travel' },
  { value: 'parking', label: 'Parking' },
  { value: 'food', label: 'Food' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'other', label: 'Other' },
]

export function defaultLabelForCategory(category: TripExpenseCategory): string {
  return TRIP_EXPENSE_CATEGORIES.find((c) => c.value === category)?.label ?? 'Other'
}

function titleOf(item: SavedItem): string {
  return item.title || item.place_name || 'Untitled place'
}

function suggestCarLeg(
  from: SavedItem,
  to: SavedItem,
  profile: TravelProfile | null
): { low: number; high: number; note: string } | null {
  if (
    from.latitude == null ||
    from.longitude == null ||
    to.latitude == null ||
    to.longitude == null ||
    !profile
  ) {
    return null
  }

  const road = estimateRoad(
    { lat: from.latitude, lng: from.longitude },
    { lat: to.latitude, lng: to.longitude }
  )
  const oneWayMiles = road.roadMiles
  if (!(oneWayMiles > 0)) return null

  let mid: number | null = null
  if (
    (profile.vehicleFuelType === 'petrol' ||
      profile.vehicleFuelType === 'diesel' ||
      profile.vehicleFuelType === 'hybrid' ||
      profile.vehicleFuelType === 'other') &&
    profile.vehicleMpg != null &&
    profile.fuelPricePencePerLitre != null
  ) {
    mid = fuelCostPence({
      returnMiles: oneWayMiles,
      imperialMpg: profile.vehicleMpg,
      pricePencePerLitre: profile.fuelPricePencePerLitre,
      vehicles: profile.vehicleCount || 1,
    })
  } else if (
    profile.vehicleFuelType === 'ev' &&
    profile.vehicleKwhPer100km != null &&
    profile.electricityPricePencePerKwh != null
  ) {
    mid = evCostPence({
      returnMiles: oneWayMiles,
      kwhPer100km: profile.vehicleKwhPer100km,
      pricePencePerKwh: profile.electricityPricePencePerKwh,
      vehicles: profile.vehicleCount || 1,
    })
  }

  if (mid == null || mid < 0) return null

  const spread = ROAD_ESTIMATE_SPREAD
  return {
    low: Math.max(0, Math.round(mid * spread.low)),
    high: Math.round(mid * spread.high),
    note: `About ${Math.round(oneWayMiles)} miles between places. ${road.label}`,
  }
}

/** Consecutive place pairs in trip order. */
export function buildTravelLegs(
  places: SavedItem[],
  expenses: TripExpenseLine[],
  profile: TravelProfile | null
): TripTravelLeg[] {
  if (places.length < 2) return []

  const byEnds = new Map<string, TripExpenseLine>()
  for (const line of expenses) {
    if (line.kind !== 'travel_leg' || !line.fromSavedItemId || !line.toSavedItemId) continue
    byEnds.set(`${line.fromSavedItemId}:${line.toSavedItemId}`, line)
  }

  const legs: TripTravelLeg[] = []
  for (let i = 0; i < places.length - 1; i++) {
    const from = places[i]
    const to = places[i + 1]
    const key = `${from.id}:${to.id}`
    const suggested = suggestCarLeg(from, to, profile)
    legs.push({
      key,
      fromId: from.id,
      toId: to.id,
      fromTitle: titleOf(from),
      toTitle: titleOf(to),
      suggestedLowPence: suggested?.low ?? null,
      suggestedHighPence: suggested?.high ?? null,
      suggestedNote: suggested?.note ?? null,
      expense: byEnds.get(key) ?? null,
    })
  }
  return legs
}

export function manualExpenses(expenses: TripExpenseLine[]): TripExpenseLine[] {
  return expenses.filter((e) => e.kind === 'manual')
}

/** Apply a typical-figure spread when the user accepts a suggested estimate. */
export function spreadSuggestedAmount(midPence: number): { low: number; high: number } {
  return {
    low: Math.max(0, Math.round(midPence * ESTIMATE_SPREAD.low)),
    high: Math.round(midPence * ESTIMATE_SPREAD.high),
  }
}

export function rowToTripExpense(row: {
  id: string
  itinerary_id: string
  kind: string
  category: string
  label: string
  amount_low_pence: number
  amount_high_pence: number
  from_saved_item_id?: string | null
  to_saved_item_id?: string | null
  note?: string | null
}): TripExpenseLine {
  return {
    id: row.id,
    itineraryId: row.itinerary_id,
    kind: row.kind as TripExpenseKind,
    category: row.category as TripExpenseCategory,
    label: row.label,
    amountLowPence: row.amount_low_pence,
    amountHighPence: row.amount_high_pence,
    fromSavedItemId: row.from_saved_item_id ?? null,
    toSavedItemId: row.to_saved_item_id ?? null,
    note: row.note ?? null,
  }
}
