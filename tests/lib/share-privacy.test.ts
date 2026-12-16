import { describe, expect, it } from 'vitest'
import { stripJourneyForShare } from '@/lib/costing/share-privacy'
import type { CostEstimateInput } from '@/lib/costing/types'

const base: CostEstimateInput = {
  party: { adults: 2, childAges: [] },
  nights: 0,
  distanceIsReturn: true,
  distanceMiles: 42,
  routeSource: 'google_routes',
  fuelType: 'petrol',
  imperialMpg: 45,
  kwhPer100km: null,
  fuelPricePencePerLitre: 145,
  electricityPricePencePerKwh: null,
  vehicles: 1,
  parkingPence: 500,
  tollsPence: null,
  adultTicketPence: 1200,
  childTicketPence: 600,
  foodMode: 'allowance',
  foodPencePerPersonPerDay: 1500,
  foodGroupTotalPence: null,
  rooms: 1,
  accommodationPencePerNight: null,
}

describe('stripJourneyForShare', () => {
  it('removes home and vehicle signals from shared cost inputs', () => {
    const stripped = stripJourneyForShare(base)
    expect(stripped).not.toBeNull()
    expect(stripped!.distanceMiles).toBeNull()
    expect(stripped!.imperialMpg).toBeNull()
    expect(stripped!.fuelPricePencePerLitre).toBeNull()
    expect(stripped!.routeSource).toBe('manual')
    expect(stripped!.adultTicketPence).toBe(1200)
    expect(stripped!.parkingPence).toBe(500)
  })

  it('returns null for null inputs', () => {
    expect(stripJourneyForShare(null)).toBeNull()
  })
})
