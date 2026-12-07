import { calculateCost } from '@/lib/costing/calculate'
import { estimateRoad } from '@/lib/costing/distance'
import type { CostEstimate, CostEstimateInput } from '@/lib/costing/types'
import { DEFAULT_VEHICLE, judge } from '@/lib/discover/afford'
import type { Verdict } from '@/lib/discover/types'
import type { TravelProfile } from '@/lib/travel-profile'

/** The parts of a saved item the costing needs. */
export interface SavedItemCostSource {
  latitude: number | null
  longitude: number | null
  experience_kind?: string | null
}

export interface SavedItemSeed {
  input: CostEstimateInput
  /** Plain words about where the starting figures came from. */
  basis: string
  roadMiles: number | null
  driveMinutes: number | null
}

/** Nights are only guessed for kinds that are normally overnight. The person can change it. */
export function defaultNights(kind: string | null | undefined): number {
  if (kind === 'weekend_break') return 2
  if (kind === 'holiday') return 7
  return 0
}

/**
 * Starting figures for a saved place.
 * Distance comes from the travel profile's home location when both ends are known.
 * Tickets and parking are left blank. They are unknown until someone adds them, and unknown is never free.
 */
export function seedForSavedItem(item: SavedItemCostSource, profile: TravelProfile | null): SavedItemSeed {
  const fuelType = profile?.vehicleFuelType ?? DEFAULT_VEHICLE.fuelType
  const isElectric = fuelType === 'ev'

  const mpgKnown = profile?.vehicleMpg != null
  const fuelPriceKnown = profile?.fuelPricePencePerLitre != null
  const assumedVehicle = !isElectric && (!mpgKnown || !fuelPriceKnown)

  let roadMiles: number | null = null
  let driveMinutes: number | null = null
  if (
    profile?.originLatitude != null &&
    profile.originLongitude != null &&
    item.latitude != null &&
    item.longitude != null
  ) {
    const road = estimateRoad(
      { lat: profile.originLatitude, lng: profile.originLongitude },
      { lat: item.latitude, lng: item.longitude }
    )
    roadMiles = road.roadMiles
    driveMinutes = road.driveMinutesOneWay
  }

  const nights = defaultNights(item.experience_kind)
  const adults = profile?.adults ?? 2
  const childAges = profile?.childAges ?? []

  const input: CostEstimateInput = {
    party: { adults, childAges },
    nights,
    transport: 'car',
    distanceIsReturn: false,
    distanceMiles: roadMiles,
    routeSource: roadMiles != null ? 'estimated_road' : 'manual',
    fuelType,
    imperialMpg: isElectric ? null : (profile?.vehicleMpg ?? DEFAULT_VEHICLE.imperialMpg),
    kwhPer100km: isElectric ? (profile?.vehicleKwhPer100km ?? null) : null,
    fuelPricePencePerLitre: isElectric
      ? null
      : (profile?.fuelPricePencePerLitre ?? DEFAULT_VEHICLE.fuelPricePencePerLitre),
    electricityPricePencePerKwh: isElectric ? (profile?.electricityPricePencePerKwh ?? null) : null,
    vehicles: profile?.vehicleCount ?? 1,
    parkingPence: null,
    tollsPence: null,
    adultTicketPence: null,
    childTicketPence: null,
    foodMode: 'allowance',
    foodPencePerPersonPerDay: profile?.foodAllowancePence ?? null,
    foodGroupTotalPence: null,
    rooms: null,
    accommodationPencePerNight: null,
    fieldStatus: assumedVehicle ? { travel: 'estimated' } : undefined,
  }

  const parts: string[] = []
  if (profile) {
    parts.push(
      profile.originPostcode || profile.originTown
        ? `From ${profile.originPostcode ?? profile.originTown}.`
        : 'From your travel profile.'
    )
  } else {
    parts.push('No travel profile yet, so this assumes 2 adults and a typical car.')
  }
  if (roadMiles != null) {
    parts.push('Distance is an estimated road distance, not a route. Check it before you set off.')
  } else if (item.latitude == null || item.longitude == null) {
    parts.push('This place has no location yet, so add the distance yourself.')
  } else {
    parts.push('Add your home postcode in your profile to work out the distance. Or type it in.')
  }
  if (nights > 0) parts.push(`Starts at ${nights} nights. Change it if you are away for longer or shorter.`)

  return { input, basis: parts.join(' '), roadMiles, driveMinutes }
}

export interface SavedItemQuickEstimate {
  estimate: CostEstimate
  roadMiles: number | null
  driveMinutes: number | null
  /** Where the figures came from. A saved scenario is the person's own. */
  basis: 'saved' | 'profile'
}

/** A scenario row, as stored. Only the fields the quick estimate needs. */
export interface StoredScenarioLike {
  inputs: CostEstimateInput | null
}

/**
 * The best available estimate for a saved place:
 * the person's saved scenario if there is one, otherwise a quick one from their profile.
 */
export function quickEstimate(
  item: SavedItemCostSource,
  profile: TravelProfile | null,
  scenario?: StoredScenarioLike | null
): SavedItemQuickEstimate {
  // Distance always comes from home to the place, so distance filters work whether or not
  // the person has saved their own figures. The cost uses their figures when they exist.
  const seed = seedForSavedItem(item, profile)
  if (scenario?.inputs) {
    return {
      estimate: calculateCost(scenario.inputs),
      roadMiles: seed.roadMiles,
      driveMinutes: seed.driveMinutes,
      basis: 'saved',
    }
  }
  return {
    estimate: calculateCost(seed.input),
    roadMiles: seed.roadMiles,
    driveMinutes: seed.driveMinutes,
    basis: 'profile',
  }
}

export interface BudgetVerdict {
  verdict: Verdict
  /** True only when the full cost is known and the whole range sits within the budget. */
  affordable: boolean
}

/**
 * Judge an estimate against a budget.
 * An incomplete estimate is never "affordable". It can only be "over" (a known part already beats the budget)
 * or "might fit".
 */
export function budgetVerdict(estimate: CostEstimate, budgetPence: number | null): BudgetVerdict {
  const verdict = judge(estimate, [], budgetPence)
  return { verdict, affordable: verdict === 'fits' }
}
