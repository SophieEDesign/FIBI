import { describe, expect, it } from 'vitest'
import { quickEstimate } from '@/lib/costing/saved-item'
import { mapExperienceToBaselinePricing } from '@/lib/experiences/mappers'
import { PUBLIC_EXPERIENCE_COLUMNS } from '@/lib/experiences/repository'
import {
  buildPublicDirectoryPrefillParams,
  sanitizePublicSubmissionInput,
} from '@/lib/experiences/submissions'
import type { TravelProfile } from '@/lib/travel-profile'
import type { Experience } from '@/types/database'

describe('Directory privacy & costing separation guarantees', () => {
  it('PUBLIC_EXPERIENCE_COLUMNS never exposes user IDs, submitter IDs, moderator notes, or personal fields', () => {
    const cols = PUBLIC_EXPERIENCE_COLUMNS.split(',').map((c) => c.trim())
    const forbidden = [
      'user_id',
      'submitted_by',
      'reviewed_by',
      'moderator_notes',
      'origin_postcode',
      'origin_latitude',
      'origin_longitude',
      'notes',
      'screenshot_url',
      'destination_url',
    ]
    for (const col of forbidden) {
      expect(cols).not.toContain(col)
    }
  })

  it('sanitizePublicSubmissionInput strips private saved_item / travel_profile fields and rejects social post URLs', () => {
    const rejected = sanitizePublicSubmissionInput({
      name: 'Hidden Cove',
      official_url: 'https://www.instagram.com/p/C9secret/',
    })
    expect(rejected.ok).toBe(false)

    const cleaned = sanitizePublicSubmissionInput({
      name: 'Stourhead Gardens',
      city: 'Warminster',
      country: 'United Kingdom',
      official_url: 'https://www.nationaltrust.org.uk/visit/wiltshire/stourhead?utm_source=ig',
      adult_ticket_pence: 2000,
      // Attempted injection of private user fields:
      notes: 'Going with Mum for her birthday',
      screenshot_url: 'https://private-bucket.supabase.co/screenshots/user123.png',
      planned_date: '2027-05-01',
      origin_postcode: 'SO50 5AA',
      fuel_price_pence_per_litre: 149,
      user_id: '00000000-0000-0000-0000-000000000123',
    })

    expect(cleaned.ok).toBe(true)
    if (!cleaned.ok) return

    const keys = Object.keys(cleaned.data)
    expect(keys).not.toContain('notes')
    expect(keys).not.toContain('screenshot_url')
    expect(keys).not.toContain('planned_date')
    expect(keys).not.toContain('origin_postcode')
    expect(keys).not.toContain('fuel_price_pence_per_litre')
    expect(keys).not.toContain('user_id')
    expect(cleaned.data.normalized_official_url).toBe(
      'https://nationaltrust.org.uk/visit/wiltshire/stourhead'
    )
    expect(cleaned.data.submitter_email).toBeNull()
  })

  it('keeps the public credit name only when the contributor opts in, and never stores user identifiers with it', () => {
    const notOptedIn = sanitizePublicSubmissionInput({
      name: 'Hidden Cove',
      credit_display_name: 'Sophie',
      show_credit: false,
    })
    expect(notOptedIn.ok).toBe(true)
    if (!notOptedIn.ok) return
    expect(notOptedIn.data.show_credit).toBe(false)
    expect(notOptedIn.data.credit_display_name).toBeNull()

    const optedIn = sanitizePublicSubmissionInput({
      name: 'Hidden Cove',
      credit_display_name: '  Sophie  ',
      show_credit: true,
      submitted_by: '00000000-0000-0000-0000-000000000999',
    })
    expect(optedIn.ok).toBe(true)
    if (!optedIn.ok) return
    expect(optedIn.data.show_credit).toBe(true)
    expect(optedIn.data.credit_display_name).toBe('Sophie')
    expect(Object.keys(optedIn.data)).not.toContain('submitted_by')

    const emptyName = sanitizePublicSubmissionInput({
      name: 'Hidden Cove',
      credit_display_name: '   ',
      show_credit: true,
    })
    expect(emptyName.ok).toBe(true)
    if (!emptyName.ok) return
    expect(emptyName.data.show_credit).toBe(false)
  })

  it('buildPublicDirectoryPrefillParams never includes private notes, screenshots, social URLs, or planned dates', () => {
    const params = buildPublicDirectoryPrefillParams({
      title: 'Amazing TikTok Cafe',
      place_name: 'Koru Beach Club',
      location_city: 'Budleigh Salterton',
      location_country: 'United Kingdom',
      url: 'https://www.tiktok.com/@foodie/video/987654321',
      official_url: null,
      experience_kind: 'restaurant',
    })

    expect(params.get('name')).toBe('Koru Beach Club')
    expect(params.get('city')).toBe('Budleigh Salterton')
    expect(params.get('official_url')).toBeNull()
    expect(params.has('notes')).toBe(false)
    expect(params.has('screenshot_url')).toBe(false)
    expect(params.has('planned_date')).toBe(false)
    expect(params.has('url')).toBe(false)
  })

  it('calculates distinct personalised trip totals for two different travel profiles from the same canonical experience without mutating canonical prices', () => {
    const canonicalExp: Experience = {
      id: 'exp-eden',
      slug: 'eden-project',
      venue_experience_id: null,
      official_url_checked_at: null,
      official_url_check_status: null,
      official_url_check_http_status: null,
      official_url_override: false,
      dates_verified_at: null,
      name: 'Eden Project',
      summary: 'Rainforest biomes in Cornwall',
      description: null,
      category: 'attraction',
      experience_type: 'place',
      featured: true,
      where_label: 'Cornwall',
      venue_name: null,
      formatted_address: null,
      city: 'Par',
      region: 'South West',
      country: 'United Kingdom',
      country_code: 'GB',
      latitude: 50.3601,
      longitude: -4.7447,
      road_estimate_reliable: true,
      google_place_id: null,
      schedule_type: 'permanent',
      start_date: null,
      end_date: null,
      recurrence_note: null,
      recurring_months: [],
      default_nights: 0,
      supported_transport: ['car'],
      official_url: 'https://www.edenproject.com',
      normalized_official_url: 'https://edenproject.com',
      booking_url: null,
      currency: 'GBP',
      adult_ticket_pence: 3800,
      child_ticket_pence: 1200,
      age_free_under: 5,
      age_adult_from: 17,
      parking_pence: 0,
      food_per_person_day_pence: 1600,
      stay_per_night_pence: null,
      extra_spend_pence: null,
      extra_unknown: [],
      price_note: null,
      price_status: 'exact',
      price_source: 'official_site',
      price_source_url: null,
      price_verified_at: '2026-12-01T00:00:00Z',
      status: 'published',
      origin_source: 'catalogue_seed',
      source_attribution: null,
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
      affiliate_disclosure_label: null,
      published_at: '2026-12-01T00:00:00Z',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    }

    const baseline = mapExperienceToBaselinePricing(canonicalExp)

    const linkedItem = {
      latitude: 50.3601,
      longitude: -4.7447,
      experience_kind: 'attraction',
      experience_id: 'exp-eden',
      canonicalBaseline: baseline,
    }

    const soloCornwallProfile: TravelProfile = {
      id: 'tp-1',
      label: 'Home',
      isDefault: true,
      originPostcode: 'TR1 1AA',
      originTown: 'Truro',
      originCountry: 'GB',
      originLatitude: 50.2632,
      originLongitude: -5.051,
      currency: 'GBP',
      adults: 1,
      childAges: [],
      transportPreference: 'car',
      preferredAirports: [],
      preferredStations: [],
      preferredPorts: [],
      vehicleFuelType: 'petrol',
      vehicleMpg: 45,
      vehicleKwhPer100km: null,
      fuelPricePencePerLitre: 145,
      electricityPricePencePerKwh: null,
      vehicleCount: 1,
      foodAllowancePence: 1600,
      accommodationType: null,
      accommodationBudgetPence: null,
    }

    const familyLondonProfile: TravelProfile = {
      ...soloCornwallProfile,
      id: 'tp-2',
      originPostcode: 'SW1A 1AA',
      originTown: 'London',
      originLatitude: 51.5014,
      originLongitude: -0.1419,
      adults: 2,
      childAges: [8, 11],
    }

    const soloCost = quickEstimate(linkedItem, soloCornwallProfile, null)
    const familyCost = quickEstimate(linkedItem, familyLondonProfile, null)

    expect(soloCost.basis).toBe('experience')
    expect(familyCost.basis).toBe('experience')
    expect(familyCost.estimate.totalHighPence).toBeGreaterThan(
      soloCost.estimate.totalHighPence! * 2
    )
    expect(canonicalExp.adult_ticket_pence).toBe(3800)
    expect(canonicalExp.child_ticket_pence).toBe(1200)
  })
})
