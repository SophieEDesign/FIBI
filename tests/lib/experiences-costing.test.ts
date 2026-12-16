import { describe, expect, it } from 'vitest'
import { calculateCost } from '@/lib/costing/calculate'
import { quickEstimate, seedForSavedItem } from '@/lib/costing/saved-item'
import {
  mapExperienceRowToCatalogueItem,
  mapExperienceToBaselinePricing,
} from '@/lib/experiences/mappers'
import { PUBLIC_EXPERIENCE_COLUMNS } from '@/lib/experiences/repository'
import type { TravelProfile } from '@/lib/travel-profile'
import type { Experience, ExperienceOccurrence } from '@/types/database'

const sampleExperience: Experience = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'eden-project',
  venue_experience_id: null,
  name: 'The Eden Project',
  summary: 'The rainforest biome, the gardens and the zip wire if you dare.',
  description: null,
  category: 'attraction',
  experience_type: 'place',
  featured: true,
  where_label: 'Cornwall',
  venue_name: 'The Eden Project',
  formatted_address: 'Bodelva, Par PL24 2SG',
  city: 'St Austell',
  region: 'Cornwall',
  country: 'United Kingdom',
  country_code: 'GB',
  latitude: 50.3624,
  longitude: -4.7447,
  road_estimate_reliable: true,
  google_place_id: 'ChIJ_eden_project',
  schedule_type: 'permanent',
  start_date: null,
  end_date: null,
  recurrence_note: null,
  recurring_months: [],
  default_nights: 2,
  supported_transport: ['car'],
  official_url: 'https://www.edenproject.com/',
  normalized_official_url: 'https://edenproject.com',
  booking_url: 'https://www.edenproject.com/visit',
  currency: 'GBP',
  adult_ticket_pence: 3700,
  child_ticket_pence: 1800,
  age_free_under: 5,
  age_adult_from: 16,
  parking_pence: 0,
  food_per_person_day_pence: 2800,
  stay_per_night_pence: 11500,
  extra_spend_pence: null,
  extra_unknown: [],
  price_note: 'Tickets are cheaper if booked ahead. Two nights nearby.',
  price_status: 'estimated',
  price_source: 'editorial',
  price_source_url: 'https://www.edenproject.com/',
  price_verified_at: '2026-12-07T12:00:00Z',
  status: 'published',
  origin_source: 'catalogue_seed',
  source_attribution: 'FIBI editorial starter guide',
  has_affiliate_link: false,
  tags: [],
  suggested_duration: null,
  seo_title: null,
  seo_description: null,
  image_search_url: null,
  image_alt_candidate: null,
  accommodation_type: null,
  facilities: [],
  family_friendly: null,
  adults_only: null,
  pets_allowed: null,
  max_occupancy: null,
  min_nights: null,
  seasonal_availability: null,
  breakfast_included: null,
  breakfast_note: null,
  additional_fees: [],
  accessibility_note: null,
  rate_basis: null,
  rate_source_url: null,
  rate_checked_on: null,
  source_verification: null,
  image_permission_status: null,
  booking_checks: null,
  official_url_checked_at: null,
  official_url_check_status: null,
  official_url_check_http_status: null,
  official_url_override: false,
  dates_verified_at: null,
  affiliate_disclosure_label: null,
  published_at: '2026-12-07T12:00:00Z',
  created_at: '2026-12-07T12:00:00Z',
  updated_at: '2026-12-07T12:00:00Z',
}

const familyProfile: TravelProfile = {
  id: 'prof-1',
  label: 'Home',
  isDefault: true,
  originPostcode: 'SO50 5AA',
  originTown: 'Eastleigh',
  originCountry: 'GB',
  originLatitude: 50.9697,
  originLongitude: -1.3504,
  currency: 'GBP',
  adults: 2,
  childAges: [4, 10],
  transportPreference: 'car',
  preferredAirports: [],
  preferredStations: [],
  preferredPorts: [],
  vehicleFuelType: 'petrol',
  vehicleMpg: 45,
  vehicleKwhPer100km: null,
  fuelPricePencePerLitre: 142,
  electricityPricePencePerKwh: null,
  vehicleCount: 1,
  foodAllowancePence: 1800,
  accommodationType: null,
  accommodationBudgetPence: null,
}

describe('canonical experience costing separation', () => {
  it('keeps unlinked saved items working identically without canonical baseline', () => {
    const unlinked = {
      latitude: 50.3624,
      longitude: -4.7447,
      experience_kind: 'attraction',
      experience_id: null,
    }
    const est = quickEstimate(unlinked, familyProfile, null)
    expect(est.basis).toBe('profile')
    expect(est.estimate.complete).toBe(false)
    const seed = seedForSavedItem(unlinked, familyProfile)
    expect(seed.input.adultTicketPence).toBeNull()
    expect(seed.input.nights).toBe(0)
  })

  it('combines canonical unit prices with private travel profile without leaking private data onto baseline', () => {
    const baseline = mapExperienceToBaselinePricing(sampleExperience)
    expect(baseline).not.toHaveProperty('originPostcode')
    expect(baseline).not.toHaveProperty('adults')

    const linked = {
      latitude: sampleExperience.latitude,
      longitude: sampleExperience.longitude,
      experience_kind: 'attraction',
      experience_id: sampleExperience.id,
      canonicalBaseline: baseline,
    }
    const seed = seedForSavedItem(linked, familyProfile)
    expect(seed.input.nights).toBe(2)
    expect(seed.input.adultTicketPence).toBe(3700)
    expect(seed.input.childTicketPence).toBe(1800)
    expect(seed.input.ageRules).toEqual({ freeUnderAge: 5, adultFromAge: 16 })
    // User's personal food allowance overrides canonical baseline food estimate
    expect(seed.input.foodPencePerPersonPerDay).toBe(1800)
    expect(seed.input.accommodationPencePerNight).toBe(11500)
    expect(seed.input.fieldStatus?.tickets).toBe('estimated')

    const quick = quickEstimate(linked, familyProfile, null)
    expect(quick.basis).toBe('experience')
    expect(quick.estimate.complete).toBe(true)
  })

  it('gives saved personal cost_scenarios priority over canonical baseline prices', () => {
    const baseline = mapExperienceToBaselinePricing(sampleExperience)
    const linked = {
      latitude: sampleExperience.latitude,
      longitude: sampleExperience.longitude,
      experience_kind: 'attraction',
      experience_id: sampleExperience.id,
      canonicalBaseline: baseline,
    }
    const seed = seedForSavedItem(linked, familyProfile)
    const customInputs = {
      ...seed.input,
      nights: 0,
      adultTicketPence: 0,
      childTicketPence: 0,
      parkingPence: 0,
      accommodationPencePerNight: null,
      rooms: null,
    }
    const quick = quickEstimate(linked, familyProfile, { inputs: customInputs })
    expect(quick.basis).toBe('saved')
    expect(quick.estimate.totalLowPence).toBe(calculateCost(customInputs).totalLowPence)
  })

  it('applies occurrence-specific ticket pricing and dates without merging venue identity', () => {
    const occurrence: ExperienceOccurrence = {
      id: '22222222-2222-4222-8222-222222222222',
      experience_id: sampleExperience.id,
      venue_experience_id: sampleExperience.id,
      occurrence_key: 'summer-sessions-2027-07-10',
      label: 'Eden Sessions: Saturday night',
      starts_at: '2027-07-10T18:00:00Z',
      start_date: '2027-07-10',
      end_date: '2027-07-10',
      official_url: 'https://www.edensessions.com/',
      booking_url: 'https://www.edensessions.com/tickets',
      status: 'scheduled',
      adult_ticket_pence: 6500,
      child_ticket_pence: 6500,
      currency: 'GBP',
      price_verified_at: '2026-12-07T15:00:00Z',
      created_at: '2026-12-07T15:00:00Z',
      updated_at: '2026-12-07T15:00:00Z',
    }
    const mapped = mapExperienceRowToCatalogueItem(sampleExperience, {
      occurrences: [occurrence],
      selectedOccurrence: occurrence,
    })
    expect(mapped.occurrenceId).toBe(occurrence.id)
    expect(mapped.adultTicketPence).toBe(6500)
    expect(mapped.schedule).toEqual({ type: 'fixed', start: '2027-07-10', end: '2027-07-10' })
    expect(mapped.bookingUrl).toBe('https://www.edensessions.com/tickets')
  })

  it('ensures public column projection excludes any user or private profile fields', () => {
    expect(PUBLIC_EXPERIENCE_COLUMNS).not.toContain('user_id')
    expect(PUBLIC_EXPERIENCE_COLUMNS).not.toContain('submitted_by')
    expect(PUBLIC_EXPERIENCE_COLUMNS).not.toContain('reviewed_by')
    expect(PUBLIC_EXPERIENCE_COLUMNS).not.toContain('origin_postcode')
    expect(PUBLIC_EXPERIENCE_COLUMNS).not.toContain('moderation_notes')
  })
})
