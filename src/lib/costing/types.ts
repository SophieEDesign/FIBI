export const CALCULATION_VERSION = 3 as const

export type FuelType = 'petrol' | 'diesel' | 'hybrid' | 'ev' | 'other'

export type FoodMode = 'allowance' | 'group_total' | 'skip'

/** `estimated_road` is a straight line scaled to a likely road distance. It is always shown as a range. */
export type RouteSource = 'manual' | 'google_routes' | 'straight_line' | 'estimated_road'

export type TransportMode = 'car' | 'train' | 'coach' | 'flight' | 'ferry' | 'walk_or_local'

/**
 * How a number was reached. Shown to the user next to every line.
 * - calculated: worked out from figures the user gave us (fuel from distance and MPG)
 * - estimated:  a typical figure or assumption. Always carries a range.
 * - live:       returned by a booking or fare provider. Nothing returns this yet.
 * - manual:     typed by the user
 * - unknown:    nobody has supplied it. Never counted as zero.
 */
export type PriceStatus = 'calculated' | 'estimated' | 'live' | 'manual' | 'unknown'

export type LineKey =
  | 'travel'
  | 'parking'
  | 'tolls'
  | 'transfers'
  | 'tickets'
  | 'food'
  | 'accommodation'
  | 'extras'

export interface Party {
  adults: number
  childAges: number[]
}

export interface CostLine {
  key: LineKey
  label: string
  lowPence: number | null
  highPence: number | null
  complete: boolean
  optional: boolean
  /** Kept for older saved scenarios. Use `status`. */
  source: 'estimate' | 'manual'
  status: PriceStatus
  note?: string
}

export type Confidence = 'exact' | 'estimated' | 'incomplete'

export interface CostEstimate {
  currency: 'GBP'
  calculationVersion: typeof CALCULATION_VERSION
  complete: boolean
  /** `exact` has no estimated lines. `estimated` is a range. `incomplete` has no total. */
  confidence: Confidence
  /** Null when any required line is unknown. Never treat a partial sum as this total. */
  totalLowPence: number | null
  totalHighPence: number | null
  /** Sum of complete lines only. Label this separately when complete is false. */
  knownLowPence: number
  knownHighPence: number
  perPersonLowPence: number | null
  perPersonHighPence: number | null
  partySize: number
  lines: CostLine[]
  assumptions: string[]
  missing: string[]
}

/** Children's ticket and fare rules. Both ages are optional. */
export interface AgeRules {
  /** Children younger than this go free. Null means nobody goes free. */
  freeUnderAge: number | null
  /** Children this age or older pay the adult price. Null means every child pays the child price. */
  adultFromAge: number | null
}

export interface CostEstimateInput {
  party: Party
  /** 0 for a day out. */
  nights: number
  transport?: TransportMode
  /** When false, distanceMiles is used once. When true, it is the full return. */
  distanceIsReturn: boolean
  distanceMiles: number | null
  routeSource: RouteSource
  fuelType: FuelType
  imperialMpg: number | null
  kwhPer100km: number | null
  fuelPricePencePerLitre: number | null
  electricityPricePencePerKwh: number | null
  vehicles: number
  /** Return fare for one adult. Used when transport is not a car. Null means unknown. */
  adultFarePence?: number | null
  /** Return fare for one child who pays the child price. Null means unknown. */
  childFarePence?: number | null
  /** Group total for local transfers (taxis, airport buses). Null means not entered. */
  transfersPence?: number | null
  /** Group total for anything else. Null means not entered. */
  extraSpendPence?: number | null
  ageRules?: AgeRules
  /** Null means unknown. 0 means confirmed none or free. */
  parkingPence: number | null
  tollsPence: number | null
  adultTicketPence: number | null
  childTicketPence: number | null
  foodMode: FoodMode
  foodPencePerPersonPerDay: number | null
  foodGroupTotalPence: number | null
  rooms: number | null
  accommodationPencePerNight: number | null
  /** Which inputs were typical figures rather than the user's own. Missing keys default to manual. */
  fieldStatus?: Partial<Record<LineKey, PriceStatus>>
}

export interface RouteLatLng {
  lat: number
  lng: number
}

export interface RouteQuery {
  originLabel?: string | null
  destinationLabel?: string | null
  /** Preferred when calling a live router. */
  origin?: RouteLatLng | null
  destination?: RouteLatLng | null
  /** Full return miles, for the manual provider only. */
  returnMiles?: number | null
  mode: 'car'
}

export interface RouteResult {
  distanceMetres: number
  durationSeconds: number | null
  roundTrip: boolean
  source: RouteSource
  checkedAt: string
  tollEstimatePence: number | null
  currency: 'GBP'
  /** Shown to the user. Straight-line results must say they are not a road distance. */
  label: string
}

export interface RouteProvider {
  readonly id: string
  estimate(input: RouteQuery): Promise<RouteResult | null>
}
