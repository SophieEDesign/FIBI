import { describe, expect, it } from 'vitest'
import { calculateCost } from '@/lib/costing/calculate'
import { applyCostFilters, NO_COST_FILTERS, priceSavedItem, type SavedItemPrice } from '@/lib/costing/saved-filter'
import { defaultNights, seedForSavedItem } from '@/lib/costing/saved-item'
import type { TravelProfile } from '@/lib/travel-profile'

const profile: TravelProfile = {
  id: 'p1',
  label: 'Home',
  isDefault: true,
  originPostcode: 'SO50 5AA',
  originTown: 'Eastleigh',
  originCountry: 'GB',
  originLatitude: 50.9697,
  originLongitude: -1.3504,
  currency: 'GBP',
  adults: 2,
  childAges: [8],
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
  foodAllowancePence: 1500,
  accommodationType: null,
  accommodationBudgetPence: null,
}

const durdleDoor = { latitude: 50.6229, longitude: -2.2769, experience_kind: 'day_out' }
const noLocation = { latitude: null, longitude: null, experience_kind: null }

describe('saved item cost seed', () => {
  it('works out an estimated road distance from the travel profile', () => {
    const seed = seedForSavedItem(durdleDoor, profile)
    expect(seed.roadMiles).toBeGreaterThan(40)
    expect(seed.input.routeSource).toBe('estimated_road')
    expect(seed.input.party).toEqual({ adults: 2, childAges: [8] })
  })

  it('leaves tickets blank rather than free', () => {
    const seed = seedForSavedItem(durdleDoor, profile)
    expect(seed.input.adultTicketPence).toBeNull()
    expect(calculateCost(seed.input).complete).toBe(false)
  })

  it('has no distance without a home location or a place location', () => {
    expect(seedForSavedItem(durdleDoor, { ...profile, originLatitude: null }).roadMiles).toBeNull()
    expect(seedForSavedItem(noLocation, profile).roadMiles).toBeNull()
    expect(seedForSavedItem(durdleDoor, null).roadMiles).toBeNull()
  })

  it('assumes nights for stays, weekend breaks and holidays', () => {
    expect(defaultNights('accommodation')).toBe(2)
    expect(seedForSavedItem({ ...durdleDoor, experience_kind: 'accommodation' }, profile).input.nights).toBe(2)
    expect(defaultNights('day_out')).toBe(0)
    expect(defaultNights('weekend_break')).toBe(2)
    expect(defaultNights('holiday')).toBe(7)
    expect(defaultNights(null)).toBe(0)
  })
})

describe('saved budget filters', () => {
  const dayOut = { latitude: 50.7, longitude: -1.4, experience_kind: 'day_out' }
  const weekend = { latitude: 51.38, longitude: -2.36, experience_kind: 'weekend_break' }

  /** A saved estimate with every figure supplied. */
  const fullScenario = (ticketPence: number) => {
    const seed = seedForSavedItem(durdleDoor, profile)
    return { inputs: { ...seed.input, adultTicketPence: ticketPence, childTicketPence: ticketPence, parkingPence: 0 } }
  }

  function price(item: typeof durdleDoor, scenario: ReturnType<typeof fullScenario> | null, budgetPence: number) {
    return priceSavedItem(item, profile, scenario, budgetPence)
  }

  it('never calls an unpriced place affordable', () => {
    const p = price(durdleDoor, null, 100000)
    expect(p.label).toBe('Estimate my visit')
    expect(p.verdict).not.toBe('fits')
  })

  it('calls a fully priced place within budget only when the whole range fits', () => {
    expect(price(durdleDoor, fullScenario(0), 100000).verdict).toBe('fits')
    expect(price(durdleDoor, fullScenario(5000), 1000).verdict).toBe('over')
  })

  it('still says over when a known part already beats the budget', () => {
    expect(price(durdleDoor, null, 100).verdict).toBe('over')
  })

  it('filters to places within budget and counts each group', () => {
    const items = [
      { id: 'a', source: durdleDoor, scenario: fullScenario(0) },
      { id: 'b', source: durdleDoor, scenario: null },
      { id: 'c', source: durdleDoor, scenario: fullScenario(9000) },
    ]
    const priceFor = (i: (typeof items)[number]): SavedItemPrice => price(i.source, i.scenario, 15000)
    const out = applyCostFilters(items, priceFor, { ...NO_COST_FILTERS, budgetPence: 15000, bucket: 'fits' })
    expect(out.items.map((i) => i.id)).toEqual(['a'])
    expect(out.counts.unpriced).toBe(1)
    expect(out.counts.over).toBe(1)
  })

  it('still has a distance for a place with a saved estimate', () => {
    const p = price(durdleDoor, fullScenario(0), 100000)
    expect(p.basis).toBe('saved')
    expect(p.roadMiles).toBeGreaterThan(40)
    expect(p.driveMinutes).toBeGreaterThan(0)
  })

  it('filters by overnight and by distance, and counts places with no location', () => {
    const items = [
      { id: 'near', source: dayOut },
      { id: 'far-weekend', source: weekend },
      { id: 'nowhere', source: noLocation },
    ]
    const priceFor = (i: (typeof items)[number]) => priceSavedItem(i.source, profile, null, null)

    expect(applyCostFilters(items, priceFor, { ...NO_COST_FILTERS, stay: 'overnight' }).items.map((i) => i.id)).toEqual([
      'far-weekend',
    ])
    expect(applyCostFilters(items, priceFor, { ...NO_COST_FILTERS, stay: 'day' }).items.map((i) => i.id)).toEqual([
      'near',
      'nowhere',
    ])

    const near = applyCostFilters(items, priceFor, { ...NO_COST_FILTERS, maxMiles: 60 })
    expect(near.items.map((i) => i.id)).toEqual(['near'])
    expect(near.withoutDistance).toBe(1)
  })
})
