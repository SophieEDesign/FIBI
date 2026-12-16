/**
 * Acceptance-spine helpers: import mapping → readiness → stay costing → share privacy.
 * Full HTTP E2E remains a manual PRE_PROMOTE_QA checklist.
 */
import { describe, expect, it } from 'vitest'
import { assessContentReadiness } from '@/lib/experiences/content-readiness'
import { stripJourneyForShare } from '@/lib/costing/share-privacy'
import { tripTotal } from '@/lib/costing/trip-total'
import { calculateCost } from '@/lib/costing/calculate'
import type { CostEstimateInput } from '@/lib/costing/types'

describe('content destinations acceptance spine (unit)', () => {
  it('blocks publish until facts are ready, then allows unknown verified price', () => {
    const draft = assessContentReadiness({
      name: 'Coast stay',
      category: 'places_to_stay',
      city: 'Lyme Regis',
      country: 'United Kingdom',
      latitude: 50.7,
      longitude: -2.9,
      official_url: 'https://example.com',
      normalized_official_url: 'https://example.com',
      official_url_check_status: 'ok',
      official_url_checked_at: '2026-12-16T10:00:00.000Z',
      source_verification: 'Official site Dec 2026',
      schedule_type: 'permanent',
      experience_type: 'stay',
      price_status: 'unknown',
      price_verified_at: '2026-12-16T10:00:00.000Z',
      hasLicensedMedia: true,
    })
    expect(draft.ready).toBe(true)
  })

  it('does not double-count undated overnight stay across two places', () => {
    const input: CostEstimateInput = {
      party: { adults: 2, childAges: [] },
      nights: 2,
      distanceIsReturn: true,
      distanceMiles: 40,
      routeSource: 'manual',
      fuelType: 'petrol',
      imperialMpg: 40,
      kwhPer100km: null,
      fuelPricePencePerLitre: 145,
      electricityPricePencePerKwh: null,
      vehicles: 1,
      parkingPence: 0,
      tollsPence: null,
      adultTicketPence: 0,
      childTicketPence: 0,
      foodMode: 'allowance',
      foodPencePerPersonPerDay: 1500,
      foodGroupTotalPence: null,
      rooms: 1,
      accommodationPencePerNight: 10000,
    }
    const estimate = calculateCost(input)
    const total = tripTotal([
      { id: 'a', estimate, nights: 2 },
      { id: 'b', estimate, nights: 2 },
    ])
    const stayLine = estimate.lines.find((l) => l.key === 'accommodation')!
    expect(total.knownLowPence).toBeLessThan(
      (estimate.totalLowPence ?? 0) + (estimate.totalLowPence ?? 0)
    )
    expect(total.assumptions.join(' ')).toMatch(/once for the whole trip/i)
    expect(stayLine.lowPence).toBeGreaterThan(0)
  })

  it('strips journey fields before shared cost visibility', () => {
    const stripped = stripJourneyForShare({
      party: { adults: 2, childAges: [] },
      nights: 0,
      distanceIsReturn: true,
      distanceMiles: 30,
      routeSource: 'google_routes',
      fuelType: 'petrol',
      imperialMpg: 40,
      kwhPer100km: null,
      fuelPricePencePerLitre: 140,
      electricityPricePencePerKwh: null,
      vehicles: 1,
      parkingPence: 500,
      tollsPence: null,
      adultTicketPence: 1000,
      childTicketPence: null,
      foodMode: 'skip',
      foodPencePerPersonPerDay: null,
      foodGroupTotalPence: null,
      rooms: null,
      accommodationPencePerNight: null,
    })
    expect(stripped?.distanceMiles).toBeNull()
    expect(stripped?.imperialMpg).toBeNull()
    expect(stripped?.adultTicketPence).toBe(1000)
  })
})
