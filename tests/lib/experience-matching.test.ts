import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  haversineMeters,
  nameSimilarity,
  scoreExperienceCandidates,
  type ExperienceCandidateRecord,
} from '@/lib/experiences/matching'
import {
  isSocialPlatformUrl,
  isUnlicensedSocialCdnUrl,
  normalizeOfficialUrl,
} from '@/lib/experiences/normalize-url'
import { safeFetchWithRedirects } from '@/lib/ssrf'
import type { Experience, ExperienceOccurrence } from '@/types/database'

function makeExperience(overrides: Partial<Experience>): Experience {
  return {
    id: 'exp-1',
    slug: 'sample-place',
    venue_experience_id: null,
    name: 'Sample Place',
    summary: 'Calm place to visit',
    description: null,
    category: 'attraction',
    experience_type: 'place',
    featured: false,
    where_label: 'Wiltshire',
    venue_name: null,
    formatted_address: null,
    city: 'Warminster',
    region: 'South West',
    country: 'United Kingdom',
    country_code: 'GB',
    latitude: 51.1061,
    longitude: -2.3183,
    road_estimate_reliable: true,
    google_place_id: 'ChIJ_sample_place',
    schedule_type: 'permanent',
    start_date: null,
    end_date: null,
    recurrence_note: null,
    recurring_months: [],
    default_nights: 0,
    supported_transport: ['car'],
    official_url: 'https://www.nationaltrust.org.uk/visit/wiltshire/stourhead',
    normalized_official_url: 'https://nationaltrust.org.uk/visit/wiltshire/stourhead',
    booking_url: null,
    currency: 'GBP',
    adult_ticket_pence: 2000,
    child_ticket_pence: 1000,
    age_free_under: 5,
    age_adult_from: 18,
    parking_pence: 0,
    food_per_person_day_pence: 1500,
    stay_per_night_pence: null,
    extra_spend_pence: null,
    extra_unknown: [],
    price_note: null,
    price_status: 'estimated',
    price_source: 'official_site',
    price_source_url: null,
    price_verified_at: '2026-12-01T00:00:00Z',
    status: 'published',
    origin_source: 'editorial',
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
    official_url_checked_at: null,
    official_url_check_status: null,
    official_url_check_http_status: null,
    official_url_override: false,
    dates_verified_at: null,
    affiliate_disclosure_label: null,
    published_at: '2026-12-01T00:00:00Z',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

describe('normalizeOfficialUrl & social URL guards', () => {
  it('strips tracking query parameters, www prefix, fragments, and trailing slashes', () => {
    expect(
      normalizeOfficialUrl(
        'https://www.NationalTrust.org.uk/visit/wiltshire/stourhead/?utm_source=tiktok&fbclid=abc123#tickets'
      )
    ).toBe('https://nationaltrust.org.uk/visit/wiltshire/stourhead')
  })

  it('rejects social media post URLs as canonical official URLs', () => {
    expect(isSocialPlatformUrl('https://www.tiktok.com/@traveller/video/123456')).toBe(true)
    expect(isSocialPlatformUrl('https://www.instagram.com/reel/C9xyz/')).toBe(true)
    expect(isSocialPlatformUrl('https://youtu.be/dQw4w9WgXcQ')).toBe(true)
    expect(isSocialPlatformUrl('https://www.stourhead.org.uk')).toBe(false)
    expect(normalizeOfficialUrl('https://www.tiktok.com/@traveller/video/123456')).toBeNull()
  })

  it('flags unlicensed hotlinked social CDN URLs so canonical media stays licensed', () => {
    expect(isUnlicensedSocialCdnUrl('https://p16-sign-va.tiktokcdn.com/tos-maliva-p-0068/img.jpg')).toBe(true)
    expect(isUnlicensedSocialCdnUrl('https://scontent-lhr8-1.cdninstagram.com/v/t51.2885/photo.jpg')).toBe(true)
    expect(isUnlicensedSocialCdnUrl('https://upload.wikimedia.org/wikipedia/commons/a/a1/Durdle_Door.jpg')).toBe(false)
  })
})

describe('multi-signal canonical experience matching', () => {
  it('auto-links a permanent attraction when Google Place ID and name match closely', () => {
    const stourhead = makeExperience({
      id: 'exp-stourhead',
      slug: 'stourhead',
      name: 'Stourhead',
      google_place_id: 'ChIJ_stourhead_nt',
    })

    const res = scoreExperienceCandidates(
      {
        name: 'Stourhead Gardens',
        city: 'Warminster',
        googlePlaceId: 'ChIJ_stourhead_nt',
        latitude: 51.1062,
        longitude: -2.3182,
      },
      [{ experience: stourhead }]
    )

    expect(res.decision).toBe('auto_link')
    expect(res.topMatch?.experienceId).toBe('exp-stourhead')
    expect(res.topMatch?.relation).toBe('exact_experience')
  })

  it('NEVER merges two different concerts held at the same venue even when Google Place ID and coordinates match', () => {
    const o2Venue = makeExperience({
      id: 'exp-o2-venue',
      slug: 'the-o2-arena',
      name: 'The O2 Arena',
      category: 'attraction',
      experience_type: 'venue',
      city: 'London',
      latitude: 51.503,
      longitude: 0.0032,
      google_place_id: 'ChIJ_the_o2_london',
      official_url: 'https://www.theo2.co.uk',
      normalized_official_url: 'https://theo2.co.uk',
    })

    const concertA = makeExperience({
      id: 'exp-concert-a',
      slug: 'aurora-live-at-the-o2',
      venue_experience_id: 'exp-o2-venue',
      name: 'Aurora Live in London',
      venue_name: 'The O2 Arena',
      category: 'concert',
      experience_type: 'event',
      schedule_type: 'fixed',
      start_date: '2027-05-14',
      end_date: '2027-05-14',
      city: 'London',
      latitude: 51.503,
      longitude: 0.0032,
      google_place_id: null,
      official_url: 'https://www.theo2.co.uk/events/detail/aurora',
      normalized_official_url: 'https://theo2.co.uk/events/detail/aurora',
    })

    // Incoming social save for a completely different artist at The O2
    const res = scoreExperienceCandidates(
      {
        name: 'Sam Fender at The O2',
        venueName: 'The O2 Arena',
        city: 'London',
        latitude: 51.503,
        longitude: 0.0032,
        googlePlaceId: 'ChIJ_the_o2_london',
        category: 'concert',
        scheduleType: 'fixed',
        startDate: '2027-06-20',
      },
      [{ experience: o2Venue }, { experience: concertA }]
    )

    expect(res.decision).not.toBe('auto_link')
    // Must not link to Concert A as the same experience
    const concertAMatch = res.candidates.find((c) => c.experienceId === 'exp-concert-a')
    expect(concertAMatch?.relation).not.toBe('exact_experience')

    // Should recognise The O2 as the parent venue (event_at_venue), kept separate
    expect(res.topMatch?.experienceId).toBe('exp-o2-venue')
    expect(res.topMatch?.relation).toBe('event_at_venue')
  })

  it('matches an exact dated occurrence when event title and dates overlap', () => {
    const festival = makeExperience({
      id: 'exp-edinburgh-fringe',
      slug: 'edinburgh-festival-fringe',
      name: 'Edinburgh Festival Fringe',
      category: 'festival',
      experience_type: 'series',
      schedule_type: 'recurring',
      city: 'Edinburgh',
      latitude: 55.9502,
      longitude: -3.1875,
    })

    const occ2027: ExperienceOccurrence = {
      id: 'occ-fringe-2027',
      experience_id: 'exp-edinburgh-fringe',
      venue_experience_id: null,
      occurrence_key: 'fringe-2027',
      label: '2027 Festival',
      starts_at: null,
      start_date: '2027-08-06',
      end_date: '2027-08-30',
      official_url: null,
      booking_url: null,
      status: 'scheduled',
      adult_ticket_pence: 1500,
      child_ticket_pence: 800,
      currency: 'GBP',
      price_verified_at: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    }

    const res = scoreExperienceCandidates(
      {
        name: 'Edinburgh Festival Fringe',
        city: 'Edinburgh',
        category: 'festival',
        scheduleType: 'fixed',
        startDate: '2027-08-10',
        endDate: '2027-08-12',
      },
      [{ experience: festival, occurrences: [occ2027] }]
    )

    expect(res.decision).toBe('auto_link')
    expect(res.topMatch?.occurrenceId).toBe('occ-fringe-2027')
    expect(res.topMatch?.relation).toBe('exact_occurrence')
  })

  it('reduces URL weight when multiple experiences share a regional tourism website', () => {
    const sharedUrl = 'https://visitcornwall.com/beaches'
    const beachA = makeExperience({
      id: 'exp-kynance',
      slug: 'kynance-cove',
      name: 'Kynance Cove',
      city: 'Helston',
      latitude: 49.9747,
      longitude: -5.2314,
      official_url: sharedUrl,
      normalized_official_url: sharedUrl,
      google_place_id: null,
    })
    const beachB = makeExperience({
      id: 'exp-porthcurno',
      slug: 'porthcurno-beach',
      name: 'Porthcurno Beach',
      city: 'Penzance',
      latitude: 50.0434,
      longitude: -5.6542,
      official_url: sharedUrl,
      normalized_official_url: sharedUrl,
      google_place_id: null,
    })

    const res = scoreExperienceCandidates(
      {
        name: 'Fistral Beach',
        city: 'Newquay',
        officialUrl: sharedUrl,
      },
      [{ experience: beachA }, { experience: beachB }]
    )

    expect(res.decision).not.toBe('auto_link')
  })

  it('computes distance and name similarity accurately', () => {
    expect(haversineMeters(51.503, 0.0032, 51.503, 0.0032)).toBe(0)
    expect(nameSimilarity('Durdle Door', 'Visit Durdle Door')).toBeGreaterThan(0.8)
  })
})

describe('safeFetchWithRedirects hop-by-hop SSRF protection', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('blocks a public URL that redirects to cloud metadata IP 169.254.169.254 before connecting', async () => {
    // Uses example.com so the pre-connect DNS check resolves publicly without mocks.
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url === 'https://example.com/place') {
        return new Response(null, {
          status: 302,
          headers: { location: 'http://169.254.169.254/latest/meta-data/' },
        })
      }
      throw new Error(`Should never have fetched internal target: ${url}`)
    })

    await expect(safeFetchWithRedirects('https://example.com/place')).rejects.toThrow(
      /Blocked unsafe/
    )
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('blocks a redirect hop targeting 127.0.0.1 loopback', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return new Response(null, {
        status: 301,
        headers: { location: 'http://127.0.0.1:3000/api/internal' },
      })
    })

    await expect(safeFetchWithRedirects('https://example.com/go')).rejects.toThrow(
      /Blocked unsafe/
    )
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })
})
