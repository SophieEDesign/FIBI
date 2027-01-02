import type { Season } from '@/lib/discover/seasons'
import type { AgeRules, CostEstimate, CostEstimateInput, FuelType, TransportMode } from '@/lib/costing/types'
import type { LatLng } from '@/lib/costing/distance'
import type {
  ExperienceMedia,
  ExperienceOccurrence,
  ExperiencePriceSourceType,
  ExperiencePriceStatus,
  ExperienceType,
} from '@/types/database'

export type ExperienceCategory =
  | 'day_out'
  | 'attraction'
  | 'restaurant'
  | 'activity'
  | 'event'
  | 'festival'
  | 'concert'
  | 'sport'
  | 'weekend_break'
  | 'holiday'
  | 'experience'
  | 'places_to_stay'

export const CATEGORY_LABELS: Record<ExperienceCategory, string> = {
  day_out: 'Days out',
  attraction: 'Attractions',
  restaurant: 'Food and drink',
  activity: 'Activities',
  event: 'Events',
  festival: 'Festivals',
  concert: 'Concerts',
  sport: 'Sport',
  weekend_break: 'Weekend breaks',
  holiday: 'Holidays',
  experience: 'Experiences',
  places_to_stay: 'Places to stay',
}

export const CATEGORY_ORDER = Object.keys(CATEGORY_LABELS) as ExperienceCategory[]

export function isExperienceCategory(value: string): value is ExperienceCategory {
  return value in CATEGORY_LABELS
}

/**
 * When the experience can be done.
 * - permanent: any day
 * - recurring: repeats, with the months it usually runs
 * - fixed: one set of dates. None are in the catalogue because FIBI has no events provider yet.
 */
export type Schedule =
  | { type: 'permanent' }
  | { type: 'recurring'; note: string; months: number[] }
  | { type: 'fixed'; start: string; end: string | null }

export interface CatalogueItem {
  id: string
  title: string
  /** Short place line, for example "Dorset" */
  where: string
  lat: number
  lng: number
  category: ExperienceCategory
  summary: string
  schedule: Schedule
  /** 0 for a day out. */
  nights: number
  transport: TransportMode[]
  /** False when a straight line is meaningless, for example abroad. Distance is then left unknown. */
  roadEstimateReliable: boolean
  /** Costs we cannot estimate yet, for example a ferry crossing. They keep the price incomplete. */
  extraUnknown?: string[]
  adultTicketPence: number | null
  childTicketPence: number | null
  ageRules: AgeRules
  parkingPence: number | null
  foodPencePerPersonPerDay: number
  stayPencePerNight: number | null
  extraSpendPence?: number
  /** What the price covers, in plain words. */
  priceNote: string
  officialUrl: string
  /** Optional canonical directory metadata when loaded from public.experiences. */
  experienceId?: string | null
  occurrenceId?: string | null
  slug?: string
  description?: string | null
  experienceType?: ExperienceType
  featured?: boolean
  venueExperienceId?: string | null
  venueName?: string | null
  bookingUrl?: string | null
  priceStatus?: ExperiencePriceStatus
  priceSource?: ExperiencePriceSourceType | null
  priceSourceUrl?: string | null
  priceVerifiedAt?: string | null
  sourceAttribution?: string | null
  hasAffiliateLink?: boolean
  affiliateDisclosureLabel?: string | null
  affiliateGoHref?: string | null
  media?: ExperienceMedia[]
  occurrences?: ExperienceOccurrence[]
  tags?: string[]
  familyFriendly?: boolean | null
  adultsOnly?: boolean | null
  city?: string | null
  region?: string | null
  country?: string | null
}

export type Verdict = 'fits' | 'borderline' | 'over' | 'might_fit' | 'no_budget'

export interface VehicleInput {
  fuelType: FuelType
  imperialMpg: number | null
  fuelPricePencePerLitre: number | null
}

export type DiscoverOriginSource = 'typed' | 'profile'

export interface DiscoverQuery {
  origin: LatLng | null
  originLabel: string
  /** Where the starting point came from. Null when none is set. */
  originSource: DiscoverOriginSource | null
  adults: number
  childAges: number[]
  /** Total budget for the whole group, in pence. Null means no budget set. */
  budgetPence: number | null
  /** Empty means every category. */
  categories: ExperienceCategory[]
  stay: 'any' | 'day' | 'overnight'
  maxMiles: number | null
  maxMinutes: number | null
  /** 1 to 12. Null means flexible. */
  month: number | null
  season?: Season | null
  /** Free-text inspiration search across title, place and summary. */
  textQuery?: string | null
  /** Quick filters from the Discover chip row. */
  free?: boolean
  family?: boolean
  adultsOnly?: boolean
  /** Place slug, for example "cornwall". */
  place?: string | null
  vehicle?: VehicleInput
}

export interface DistanceInfo {
  straightMiles: number
  /** One way, estimated. */
  roadMiles: number
  /** One way, estimated. */
  driveMinutes: number
}

export interface ModeEstimate {
  mode: TransportMode
  estimate: CostEstimate
  input: CostEstimateInput
}

export interface DiscoverResult {
  item: CatalogueItem
  distance: DistanceInfo | null
  best: ModeEstimate
  alternatives: ModeEstimate[]
  verdict: Verdict
  /** Lines nobody has priced yet. Never counted as zero. */
  missing: string[]
  notes: string[]
}

export interface DiscoverResponse {
  query: {
    originLabel: string
    originSource: DiscoverOriginSource | null
    adults: number
    childAges: number[]
    budgetPence: number | null
    month: number | null
  }
  located: boolean
  results: DiscoverResult[]
  hiddenByDate: number
}
