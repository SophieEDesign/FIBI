import { calculateCost } from '@/lib/costing/calculate'
import { estimateRoad } from '@/lib/costing/distance'
import type { CostEstimate, CostEstimateInput, LineKey, PriceStatus } from '@/lib/costing/types'
import { DEFAULT_VEHICLE, judge, partyRooms } from '@/lib/discover/afford'
import type { Verdict } from '@/lib/discover/types'
import type { CanonicalExperienceCostBaseline } from '@/lib/experiences/mappers'
import type { TravelProfile } from '@/lib/travel-profile'

/** The parts of a saved item the costing needs. */
export interface SavedItemCostSource {
  latitude: number | null
  longitude: number | null
  experience_kind?: string | null
  experience_id?: string | null
  experience_occurrence_id?: string | null
  /** Optional public canonical unit baseline. Personal travel profile & saved scenarios stay separate. */
  canonicalBaseline?: CanonicalExperienceCostBaseline | null
}

export interface SavedItemSeed {
  input: CostEstimateInput
  /** Plain words about where the starting figures came from. */
  basis: string
  roadMiles: number | null
  driveMinutes: number | null
}

/** Nights are only guessed for kinds that are normally overnight. The person can change it. */
export function defaultNights(kind: string | null | undefined, canonicalDefaultNights?: number | null): number {
  if (canonicalDefaultNights != null && canonicalDefaultNights >= 0) return canonicalDefaultNights
  if (isStayKind(kind)) return 2
  if (kind === 'weekend_break') return 2
  if (kind === 'holiday') return 7
  return 0
}

function isStayKind(kind: string | null | undefined): boolean {
  return kind === 'accommodation' || kind === 'places_to_stay' || kind === 'stay'
}

/** Stay directory records use room/night rates, never admission tickets. */
export function isStayCostKind(kind: string | null | undefined, experienceType?: string | null): boolean {
  return experienceType === 'stay' || isStayKind(kind)
}

/**
 * Starting figures for a saved place.
 * Distance, party, vehicle and personal allowances come from the user's private travel profile.
 * When linked to a canonical experience, public baseline unit figures (tickets, parking, typical stay)
 * fill in only as estimated starting figures, and any saved personal scenario overrides them.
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

  const baseline = item.canonicalBaseline ?? null
  const stayKind = isStayCostKind(item.experience_kind, baseline?.experienceType ?? null)
  const nights = defaultNights(
    stayKind ? item.experience_kind ?? 'places_to_stay' : item.experience_kind,
    baseline?.defaultNights ?? (stayKind ? 2 : null)
  )
  const adults = profile?.adults ?? 2
  const childAges = profile?.childAges ?? []
  const partySize = adults + childAges.length

  const foodFromProfile = profile?.foodAllowancePence ?? null
  const foodFromBaseline = baseline?.foodPencePerPersonPerDay ?? null
  const stayFromProfile = profile?.accommodationBudgetPence ?? null
  const stayFromBaseline = baseline?.stayPencePerNight ?? null

  const fieldStatus: Partial<Record<LineKey, PriceStatus>> = {}
  if (assumedVehicle) fieldStatus.travel = 'estimated'
  if (baseline) {
    if (baseline.parkingPence != null) fieldStatus.parking = 'estimated'
    if (
      !stayKind &&
      (baseline.adultTicketPence != null || baseline.childTicketPence != null)
    ) {
      fieldStatus.tickets = 'estimated'
    }
    if (foodFromProfile == null && foodFromBaseline != null) {
      fieldStatus.food = 'estimated'
    }
    if (nights > 0 && stayFromProfile == null && stayFromBaseline != null) {
      fieldStatus.accommodation = 'estimated'
    }
    if (baseline.extraSpendPence != null) {
      fieldStatus.extras = 'estimated'
    }
  }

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
    parkingPence: baseline ? baseline.parkingPence : null,
    tollsPence: null,
    // Stay records: room/night rates only — never admission tickets.
    adultTicketPence: stayKind ? null : baseline ? baseline.adultTicketPence : null,
    childTicketPence: stayKind ? null : baseline ? baseline.childTicketPence : null,
    ageRules: stayKind ? undefined : baseline ? baseline.ageRules : undefined,
    extraSpendPence: baseline?.extraSpendPence ?? null,
    foodMode: 'allowance',
    foodPencePerPersonPerDay: foodFromProfile ?? foodFromBaseline ?? null,
    foodGroupTotalPence: null,
    rooms: nights > 0 ? partyRooms(Math.max(1, partySize)) : null,
    accommodationPencePerNight:
      nights > 0 ? (stayFromProfile ?? stayFromBaseline ?? null) : null,
    fieldStatus: Object.keys(fieldStatus).length > 0 ? fieldStatus : undefined,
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
  if (baseline) {
    parts.push(
      stayKind
        ? 'Stay rates from the FIBI directory are indicative only — not live availability.'
        : 'Ticket and venue figures come from the FIBI directory as estimates.'
    )
    if (baseline.priceNote) parts.push(baseline.priceNote)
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
  basis: 'saved' | 'experience' | 'profile'
}

/** A scenario row, as stored. Only the fields the quick estimate needs. */
export interface StoredScenarioLike {
  inputs: CostEstimateInput | null
}

/**
 * The best available estimate for a saved place:
 * 1. The person's saved scenario if there is one (personal overrides win).
 * 2. Canonical experience baseline prices combined with the person's travel profile.
 * 3. A profile-only quick estimate when unlinked.
 */
export function quickEstimate(
  item: SavedItemCostSource,
  profile: TravelProfile | null,
  scenario?: StoredScenarioLike | null
): SavedItemQuickEstimate {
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
    basis: item.canonicalBaseline ? 'experience' : 'profile',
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
