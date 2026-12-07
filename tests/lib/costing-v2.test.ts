import { describe, expect, it } from 'vitest'
import { calculateCost, estimateRoad, parseCostEstimateInput, splitParty, straightLineMiles } from '@/lib/costing'
import type { CostEstimateInput } from '@/lib/costing'

const base: CostEstimateInput = {
  party: { adults: 2, childAges: [3, 8, 15] },
  nights: 0,
  distanceIsReturn: true,
  distanceMiles: 100,
  routeSource: 'manual',
  fuelType: 'petrol',
  imperialMpg: 40,
  kwhPer100km: null,
  fuelPricePencePerLitre: 140,
  electricityPricePencePerKwh: null,
  vehicles: 1,
  parkingPence: 500,
  tollsPence: null,
  adultTicketPence: 2000,
  childTicketPence: 1000,
  foodMode: 'group_total',
  foodPencePerPersonPerDay: null,
  foodGroupTotalPence: 4000,
  rooms: null,
  accommodationPencePerNight: null,
}

describe('costing engine v2', () => {
  it('uses children’s ages for tickets: free under 5, adult price from 14', () => {
    const result = calculateCost({ ...base, ageRules: { freeUnderAge: 5, adultFromAge: 14 } })
    const tickets = result.lines.find((l) => l.key === 'tickets')!
    // 2 adults + 1 teen at adult price (3 x 2000) + one 8 year old at 1000. The 3 year old is free.
    expect(tickets.lowPence).toBe(7000)
    expect(splitParty([3, 8, 15], { freeUnderAge: 5, adultFromAge: 14 })).toEqual({
      free: 1,
      child: 1,
      adultPriced: 1,
    })
  })

  it('shows total group cost and cost per person for the whole party', () => {
    const result = calculateCost(base)
    expect(result.partySize).toBe(5)
    expect(result.totalLowPence).toBe(result.totalHighPence)
    expect(result.perPersonLowPence).toBe(Math.round(result.totalLowPence! / 5))
    expect(result.confidence).toBe('exact')
  })

  it('turns estimated inputs into a range and labels the total as estimated', () => {
    const result = calculateCost({
      ...base,
      fieldStatus: { tickets: 'estimated', parking: 'estimated' },
    })
    expect(result.complete).toBe(true)
    expect(result.confidence).toBe('estimated')
    expect(result.totalLowPence!).toBeLessThan(result.totalHighPence!)
    const tickets = result.lines.find((l) => l.key === 'tickets')!
    expect(tickets.status).toBe('estimated')
    expect(tickets.lowPence).toBeLessThan(tickets.highPence!)
  })

  it('treats a missing price as unknown, never zero', () => {
    const result = calculateCost({ ...base, adultTicketPence: null })
    expect(result.complete).toBe(false)
    expect(result.confidence).toBe('incomplete')
    expect(result.totalLowPence).toBeNull()
    expect(result.perPersonLowPence).toBeNull()
    const tickets = result.lines.find((l) => l.key === 'tickets')!
    expect(tickets.status).toBe('unknown')
    expect(tickets.lowPence).toBeNull()
  })

  it('gives a range for an estimated road distance, and still refuses a raw straight line', () => {
    const road = calculateCost({ ...base, routeSource: 'estimated_road' })
    const travel = road.lines.find((l) => l.key === 'travel')!
    expect(travel.status).toBe('estimated')
    expect(travel.lowPence!).toBeLessThan(travel.highPence!)

    const line = calculateCost({ ...base, routeSource: 'straight_line' })
    expect(line.complete).toBe(false)
    expect(line.missing).toContain('Road distance')
  })

  it('adds overnight stays, transfers and extras for a train trip with no fuel or parking', () => {
    const result = calculateCost({
      ...base,
      party: { adults: 1, childAges: [10] },
      nights: 2,
      transport: 'train',
      adultFarePence: 6000,
      childFarePence: 3000,
      transfersPence: 1500,
      extraSpendPence: 2000,
      rooms: 1,
      accommodationPencePerNight: 9000,
      adultTicketPence: 0,
      childTicketPence: 0,
      foodMode: 'allowance',
      foodPencePerPersonPerDay: 3000,
      fieldStatus: { food: 'manual' },
    })
    const keys = result.lines.map((l) => l.key)
    expect(keys).toContain('transfers')
    expect(keys).toContain('extras')
    expect(keys).toContain('accommodation')
    expect(keys).not.toContain('parking')
    expect(result.lines.find((l) => l.key === 'travel')!.lowPence).toBe(9000)
    // fares 9000 + transfers 1500 + stay 18000 + food 3 days x 2 x 3000 + extras 2000
    expect(result.totalLowPence).toBe(9000 + 1500 + 18000 + 18000 + 2000)
  })

  it('does not accept a claim of live prices', () => {
    const parsed = parseCostEstimateInput({
      adults: 1,
      childAges: [],
      fuelType: 'petrol',
      foodMode: 'skip',
      fieldStatus: { tickets: 'live' },
    })
    expect(parsed.ok).toBe(false)
  })

  it('estimates a road distance from two points', () => {
    const eastleigh = { lat: 50.9697, lng: -1.3504 }
    const durdleDoor = { lat: 50.6226, lng: -2.2766 }
    const straight = straightLineMiles(eastleigh, durdleDoor)
    expect(straight).toBeGreaterThan(40)
    expect(straight).toBeLessThan(55)
    const road = estimateRoad(eastleigh, durdleDoor)
    expect(road.roadMiles).toBeCloseTo(straight * 1.3, 5)
    expect(road.driveMinutesOneWay).toBeGreaterThan(60)
  })
})
