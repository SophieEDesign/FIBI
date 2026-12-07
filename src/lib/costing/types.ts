export const CALCULATION_VERSION = 1 as const

export type FuelType = 'petrol' | 'diesel' | 'hybrid' | 'ev' | 'other'

export type FoodMode = 'allowance' | 'group_total' | 'skip'

export type RouteSource = 'manual' | 'google_routes' | 'straight_line'

export interface Party {
  adults: number
  childAges: number[]
}

export interface CostLine {
  key: string
  label: string
  lowPence: number | null
  highPence: number | null
  complete: boolean
  optional: boolean
  source: 'estimate' | 'manual'
  note?: string
}

export interface CostEstimate {
  currency: 'GBP'
  calculationVersion: typeof CALCULATION_VERSION
  complete: boolean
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

export interface CostEstimateInput {
  party: Party
  /** 0 for a day out. */
  nights: number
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
}

export interface RouteQuery {
  originLabel?: string | null
  destinationLabel?: string | null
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
