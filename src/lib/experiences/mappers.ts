import type { TransportMode } from '@/lib/costing/types'
import type { CatalogueItem, ExperienceCategory, Schedule } from '@/lib/discover/types'
import { isExperienceCategory } from '@/lib/discover/types'
import type {
  Experience,
  ExperienceMedia,
  ExperienceOccurrence,
} from '@/types/database'

/** Public-only canonical unit cost baseline. Never contains user party, home postcode, or private notes. */
export interface CanonicalExperienceCostBaseline {
  experienceId: string
  occurrenceId: string | null
  name: string
  category: string
  experienceType: string
  defaultNights: number
  adultTicketPence: number | null
  childTicketPence: number | null
  ageRules: { freeUnderAge: number | null; adultFromAge: number | null }
  parkingPence: number | null
  foodPencePerPersonPerDay: number | null
  stayPencePerNight: number | null
  extraSpendPence: number | null
  priceNote: string | null
  priceVerifiedAt: string | null
}

const VALID_TRANSPORTS = new Set<TransportMode>([
  'car',
  'train',
  'coach',
  'flight',
  'ferry',
  'walk_or_local',
])

function parseTransports(modes: unknown): TransportMode[] {
  if (!Array.isArray(modes)) return ['car']
  const filtered = modes.filter(
    (m): m is TransportMode => typeof m === 'string' && VALID_TRANSPORTS.has(m as TransportMode)
  )
  return filtered.length > 0 ? filtered : ['car']
}

function buildSchedule(
  row: Pick<Experience, 'schedule_type' | 'start_date' | 'end_date' | 'recurrence_note' | 'recurring_months'>,
  occurrence?: ExperienceOccurrence | null
): Schedule {
  if (occurrence) {
    return {
      type: 'fixed',
      start: occurrence.start_date,
      end: occurrence.end_date ?? null,
    }
  }
  if (row.schedule_type === 'fixed' && row.start_date) {
    return {
      type: 'fixed',
      start: row.start_date,
      end: row.end_date ?? null,
    }
  }
  if (row.schedule_type === 'recurring') {
    return {
      type: 'recurring',
      note: row.recurrence_note || 'Runs periodically. Check dates before you go.',
      months: Array.isArray(row.recurring_months)
        ? row.recurring_months.map((m) => Number(m)).filter((m) => m >= 1 && m <= 12)
        : [],
    }
  }
  return { type: 'permanent' }
}

export function mapExperienceToBaselinePricing(
  row: Experience,
  occurrence?: ExperienceOccurrence | null
): CanonicalExperienceCostBaseline {
  const isStay = row.experience_type === 'stay' || row.category === 'places_to_stay'
  const defaultNights = Math.max(
    0,
    Number(row.default_nights ?? (isStay ? 2 : 0))
  )
  return {
    experienceId: row.id,
    occurrenceId: occurrence?.id ?? null,
    name: occurrence?.label ? `${row.name} (${occurrence.label})` : row.name,
    category: row.category,
    experienceType: row.experience_type,
    defaultNights,
    // Stay records never expose admission tickets.
    adultTicketPence: isStay
      ? null
      : occurrence?.adult_ticket_pence !== undefined && occurrence?.adult_ticket_pence !== null
        ? Number(occurrence.adult_ticket_pence)
        : row.adult_ticket_pence != null
          ? Number(row.adult_ticket_pence)
          : null,
    childTicketPence: isStay
      ? null
      : occurrence?.child_ticket_pence !== undefined && occurrence?.child_ticket_pence !== null
        ? Number(occurrence.child_ticket_pence)
        : row.child_ticket_pence != null
          ? Number(row.child_ticket_pence)
          : null,
    ageRules: {
      freeUnderAge: isStay ? null : row.age_free_under != null ? Number(row.age_free_under) : null,
      adultFromAge: isStay ? null : row.age_adult_from != null ? Number(row.age_adult_from) : null,
    },
    parkingPence: row.parking_pence != null ? Number(row.parking_pence) : null,
    foodPencePerPersonPerDay:
      row.food_per_person_day_pence != null ? Number(row.food_per_person_day_pence) : null,
    stayPencePerNight: row.stay_per_night_pence != null ? Number(row.stay_per_night_pence) : null,
    extraSpendPence: row.extra_spend_pence != null ? Number(row.extra_spend_pence) : null,
    priceNote: row.price_note ?? null,
    priceVerifiedAt: occurrence?.price_verified_at ?? row.price_verified_at ?? null,
  }
}

export function mapExperienceRowToCatalogueItem(
  row: Experience,
  options?: {
    media?: ExperienceMedia[]
    occurrences?: ExperienceOccurrence[]
    selectedOccurrence?: ExperienceOccurrence | null
    affiliateGoHref?: string | null
  }
): CatalogueItem {
  const category: ExperienceCategory = isExperienceCategory(row.category)
    ? row.category
    : 'experience'

  const occurrences = options?.occurrences ?? []
  const selectedOccurrence =
    options?.selectedOccurrence ??
    (row.schedule_type === 'fixed' && !row.start_date && occurrences.length > 0
      ? occurrences.find((o) => o.status === 'scheduled') ?? occurrences[0]
      : null)

  const baseline = mapExperienceToBaselinePricing(row, selectedOccurrence)
  const where =
    row.where_label ||
    row.city ||
    row.region ||
    row.country ||
    'United Kingdom'

  return {
    id: row.slug,
    slug: row.slug,
    experienceId: row.id,
    occurrenceId: selectedOccurrence?.id ?? null,
    title: row.name,
    where,
    lat: row.latitude != null ? Number(row.latitude) : 51.5074,
    lng: row.longitude != null ? Number(row.longitude) : -0.1278,
    category,
    summary: row.summary || row.description || '',
    description: row.description ?? null,
    experienceType: row.experience_type,
    featured: Boolean(row.featured),
    venueExperienceId: row.venue_experience_id ?? null,
    venueName: row.venue_name ?? null,
    schedule: buildSchedule(row, selectedOccurrence),
    nights: baseline.defaultNights,
    transport: parseTransports(row.supported_transport),
    roadEstimateReliable: row.latitude != null && row.longitude != null ? Boolean(row.road_estimate_reliable) : false,
    extraUnknown:
      Array.isArray(row.extra_unknown) && row.extra_unknown.length > 0
        ? row.extra_unknown
        : undefined,
    adultTicketPence: baseline.adultTicketPence,
    childTicketPence: baseline.childTicketPence,
    ageRules: baseline.ageRules,
    parkingPence: baseline.parkingPence,
    foodPencePerPersonPerDay: baseline.foodPencePerPersonPerDay ?? 1500,
    stayPencePerNight: baseline.stayPencePerNight,
    extraSpendPence: baseline.extraSpendPence ?? undefined,
    priceNote:
      row.price_note ||
      'Check the official site before you book to confirm current prices and availability.',
    officialUrl:
      selectedOccurrence?.official_url ||
      row.official_url ||
      selectedOccurrence?.booking_url ||
      row.booking_url ||
      '',
    bookingUrl: selectedOccurrence?.booking_url || row.booking_url || null,
    priceStatus: row.price_status,
    priceSource: row.price_source ?? null,
    priceSourceUrl: row.price_source_url ?? null,
    priceVerifiedAt: baseline.priceVerifiedAt,
    sourceAttribution: row.source_attribution ?? null,
    hasAffiliateLink: Boolean(row.has_affiliate_link),
    affiliateDisclosureLabel: row.affiliate_disclosure_label ?? null,
    affiliateGoHref: options?.affiliateGoHref ?? null,
    media: options?.media ?? [],
    occurrences,
    tags: Array.isArray(row.tags)
      ? row.tags.filter((t): t is string => typeof t === 'string' && t.trim() !== '').map((t) => t.trim().toLowerCase())
      : [],
    familyFriendly: row.family_friendly ?? null,
    adultsOnly: row.adults_only ?? null,
    city: row.city ?? null,
    region: row.region ?? null,
    country: row.country ?? null,
  }
}
