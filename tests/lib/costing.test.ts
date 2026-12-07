import { describe, expect, it } from 'vitest'
import { calculateCost, formatGbp, fuelCostPence, ManualRouteProvider, parseCostEstimateInput, poundsToPence } from '@/lib/costing'
import type { CostEstimateInput } from '@/lib/costing'
import { isUrlSafeForFetch } from '@/lib/ssrf-shared'
import { parseTravelProfileInput } from '@/lib/travel-profile'

const fixture: CostEstimateInput = {
  party: { adults: 1, childAges: [8, 5] },
  nights: 0,
  distanceIsReturn: true,
  distanceMiles: 240,
  routeSource: 'manual',
  fuelType: 'petrol',
  imperialMpg: 40,
  kwhPer100km: null,
  fuelPricePencePerLitre: 140,
  electricityPricePencePerKwh: null,
  vehicles: 1,
  parkingPence: 1000,
  tollsPence: null,
  adultTicketPence: 2000,
  childTicketPence: 1000,
  foodMode: 'group_total',
  foodPencePerPersonPerDay: 5000,
  foodGroupTotalPence: 3000,
  rooms: null,
  accommodationPencePerNight: null,
}

describe('costing engine', () => {
  it('matches the UK fuel fixture of £38.19', () => {
    expect(fuelCostPence({
      returnMiles: 240,
      imperialMpg: 40,
      pricePencePerLitre: 140,
      vehicles: 1,
    })).toBe(3819)
    expect(formatGbp(3819)).toBe('£38.19')
  })

  it('builds the worked day-trip total of £118.19 without double-counting food', () => {
    const result = calculateCost(fixture)
    expect(result.complete).toBe(true)
    expect(result.totalLowPence).toBe(11819)
    expect(formatGbp(result.totalLowPence!)).toBe('£118.19')
    const food = result.lines.find((line) => line.key === 'food')
    expect(food?.lowPence).toBe(3000)
  })

  it('does not present a partial sum as a complete total when tickets are missing', () => {
    const result = calculateCost({
      ...fixture,
      adultTicketPence: null,
      childTicketPence: null,
    })
    expect(result.complete).toBe(false)
    expect(result.totalLowPence).toBeNull()
    expect(result.knownLowPence).toBe(7819)
    expect(result.missing).toContain('Tickets')
  })

  it('doubles fuel for a second vehicle and accepts free admission', () => {
    const twoCars = calculateCost({ ...fixture, vehicles: 2, adultTicketPence: 0, childTicketPence: 0 })
    expect(twoCars.lines.find((line) => line.key === 'travel')?.lowPence).toBe(7637)
    expect(twoCars.lines.find((line) => line.key === 'tickets')?.lowPence).toBe(0)
    expect(twoCars.complete).toBe(true)
  })

  it('uses one-way distance as a return journey and ignores straight-line fuel', () => {
    const oneWay = calculateCost({ ...fixture, distanceIsReturn: false, distanceMiles: 120 })
    const returned = calculateCost(fixture)
    expect(oneWay.lines.find((line) => line.key === 'travel')?.lowPence).toBe(
      returned.lines.find((line) => line.key === 'travel')?.lowPence
    )

    const straight = calculateCost({ ...fixture, routeSource: 'straight_line' })
    expect(straight.complete).toBe(false)
    expect(straight.lines.find((line) => line.key === 'travel')?.lowPence).toBeNull()
    expect(straight.missing).toContain('Road distance')
  })

  it('charges no accommodation on a day out and prices an electric return', () => {
    const day = calculateCost({ ...fixture, nights: 0, accommodationPencePerNight: 12000, rooms: 1 })
    expect(day.lines.some((line) => line.key === 'accommodation')).toBe(false)

    const ev = calculateCost({
      ...fixture,
      fuelType: 'ev',
      imperialMpg: null,
      kwhPer100km: 15,
      electricityPricePencePerKwh: 30,
      distanceMiles: 100,
    })
    expect(ev.lines.find((line) => line.key === 'travel')?.lowPence).toBe(724)
  })

  it('rejects an invalid party and a bad postcode before any calculation', () => {
    expect(parseCostEstimateInput({ ...fixture, adults: 1, childAges: [18], nights: 0, vehicles: 1, fuelType: 'petrol', foodMode: 'skip', routeSource: 'manual' }).ok).toBe(false)
    expect(parseTravelProfileInput({
      adults: 2,
      childAges: [],
      transportPreference: 'car',
      vehicleFuelType: 'petrol',
      vehicleCount: 1,
      originPostcode: 'not a postcode',
    }).ok).toBe(false)
    expect(poundsToPence('1.40')).toBe(140)
    expect(poundsToPence('1.405')).toBe('invalid')
  })
})

describe('manual route provider', () => {
  it('labels a typed distance as manual', async () => {
    const route = await new ManualRouteProvider().estimate({ mode: 'car', returnMiles: 10 })
    expect(route?.source).toBe('manual')
    expect(route?.label).toMatch(/not a live route/i)
    expect(route?.distanceMetres).toBe(16093)
  })
})

describe('ssrf url checks', () => {
  it('allows public https and blocks private or non-http urls', () => {
    expect(isUrlSafeForFetch('https://example.com/place')).toBe(true)
    expect(isUrlSafeForFetch('http://127.0.0.1/secret')).toBe(false)
    expect(isUrlSafeForFetch('http://169.254.169.254/latest')).toBe(false)
    expect(isUrlSafeForFetch('file:///etc/passwd')).toBe(false)
    expect(isUrlSafeForFetch('http://localhost/admin')).toBe(false)
    // Decimal / weird IP forms that map to loopback or metadata
    expect(isUrlSafeForFetch('http://2130706433/')).toBe(false)
    expect(isUrlSafeForFetch('http://2852039166/')).toBe(false)
    expect(isUrlSafeForFetch('http://0x7f.0.0.1/')).toBe(false)
    expect(isUrlSafeForFetch('https://user:pass@example.com/')).toBe(false)
  })
})
