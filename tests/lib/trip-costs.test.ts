import { describe, expect, it } from 'vitest'
import { calculateCost } from '@/lib/costing/calculate'
import { seedForSavedItem } from '@/lib/costing/saved-item'
import { tripTotal, tripTotalLabel, tripTotalNote, type TripPlace } from '@/lib/costing/trip-total'
import type { CostEstimateInput } from '@/lib/costing/types'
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
const lulworth = { latitude: 50.6199, longitude: -2.2491, experience_kind: 'day_out' }
const noLocation = { latitude: null, longitude: null, experience_kind: 'day_out' }

function priced(
  item: { latitude: number | null; longitude: number | null; experience_kind: string },
  overrides: Partial<CostEstimateInput> = {}
) {
  const input = {
    ...seedForSavedItem(item, profile).input,
    parkingPence: 600,
    adultTicketPence: 1000,
    childTicketPence: 500,
    ...overrides,
  }
  return calculateCost(input)
}

function place(id: string, estimate: ReturnType<typeof priced> | null, extra: Partial<TripPlace> = {}): TripPlace {
  return { id, estimate, nights: 0, ...extra }
}

describe('trip total', () => {
  it('counts a shared journey, parking and food once for the same day', () => {
    const a = priced(durdleDoor)
    const b = priced(lulworth)
    const total = tripTotal([place('a', a, { day: '2026-08-01' }), place('b', b, { day: '2026-08-01' })])

    const naiveLow = (a.totalLowPence ?? 0) + (b.totalLowPence ?? 0)
    expect(total.complete).toBe(true)
    expect(total.totalLowPence).not.toBeNull()
    expect(total.totalLowPence as number).toBeLessThan(naiveLow)

    // Tickets are different for every place, so both are in.
    const ticketsA = a.lines.find((l) => l.key === 'tickets')!
    const ticketsB = b.lines.find((l) => l.key === 'tickets')!
    const travelA = a.lines.find((l) => l.key === 'travel')!
    expect(total.knownLowPence).toBeGreaterThanOrEqual((ticketsA.lowPence ?? 0) + (ticketsB.lowPence ?? 0) + (travelA.lowPence ?? 0))
  })

  it('charges the journey again for a different day on a day trip', () => {
    const a = priced(durdleDoor)
    const sameDay = tripTotal([place('a', a, { day: '2026-08-01' }), place('b', a, { day: '2026-08-01' })])
    const twoDays = tripTotal([place('a', a, { day: '2026-08-01' }), place('b', a, { day: '2026-08-02' })])
    expect(twoDays.totalLowPence as number).toBeGreaterThan(sameDay.totalLowPence as number)
  })

  it('counts one return journey and one stay for an overnight trip without separate stay days', () => {
    const stay = {
      nights: 2,
      accommodationPencePerNight: 9000,
      rooms: 1,
    }
    const a = priced(durdleDoor, stay)
    const b = priced(lulworth, stay)
    // Same undated outing: one shared stay + one shared journey.
    const total = tripTotal([
      place('a', a, { nights: 2 }),
      place('b', b, { nights: 2 }),
    ])

    const accommodation = a.lines.find((l) => l.key === 'accommodation')!
    expect(accommodation.lowPence).toBeGreaterThan(0)
    const naiveLow = (a.totalLowPence ?? 0) + (b.totalLowPence ?? 0)
    expect(total.totalLowPence as number).toBeLessThan(naiveLow)
    // The stay is in once, not twice.
    expect(naiveLow - (total.totalLowPence as number)).toBeGreaterThanOrEqual(accommodation.lowPence as number)
    expect(total.assumptions.join(' ')).toMatch(/once for the whole trip/i)
  })

  it('sums stays when overnight places fall on different planned days', () => {
    const stay = {
      nights: 1,
      accommodationPencePerNight: 9000,
      rooms: 1,
    }
    const a = priced(durdleDoor, stay)
    const b = priced(lulworth, stay)
    const total = tripTotal([
      place('a', a, { nights: 1, day: '2026-08-01' }),
      place('b', b, { nights: 1, day: '2026-08-02' }),
    ])
    const accommodation = a.lines.find((l) => l.key === 'accommodation')!
    const naiveStay = (accommodation.lowPence ?? 0) * 2
    expect(total.assumptions.join(' ')).toMatch(/own stay/i)
    // Tickets still de-duplicated travel/food per day; stays are additive.
    expect(total.knownLowPence).toBeGreaterThanOrEqual(naiveStay)
  })

  it('does not give a total when a ticket price is missing, and does not count it as zero', () => {
    const a = priced(durdleDoor)
    const missing = priced(lulworth, { adultTicketPence: null, childTicketPence: null })
    const total = tripTotal([place('a', a, { day: '2026-08-01' }), place('b', missing, { day: '2026-08-01' })])

    expect(total.complete).toBe(false)
    expect(total.totalLowPence).toBeNull()
    expect(total.totalHighPence).toBeNull()
    expect(total.perPersonLowPence).toBeNull()
    expect(total.unpricedPlaceIds).toEqual(['b'])
    expect(total.knownHighPence).toBeGreaterThan(0)
    expect(total.confidence).toBe('incomplete')
    expect(tripTotalLabel(total)).toMatch(/priced so far/)
    expect(tripTotalNote(total)).toMatch(/1 place needs a price/i)
  })

  it('treats a place with no estimate as not priced', () => {
    const a = priced(durdleDoor)
    const total = tripTotal([place('a', a), place('b', null)])
    expect(total.complete).toBe(false)
    expect(total.unpricedPlaceIds).toContain('b')
  })

  it('uses a shared journey from another place when one place has no location', () => {
    const located = priced(durdleDoor)
    const unlocated = priced(noLocation)
    expect(unlocated.complete).toBe(false)

    const total = tripTotal([place('a', located, { day: '2026-08-01' }), place('b', unlocated, { day: '2026-08-01' })])
    expect(total.missingShared).not.toContain('Travel')
    expect(total.complete).toBe(true)
  })

  it('reports a shared line nobody has priced', () => {
    const unlocated = priced(noLocation)
    const total = tripTotal([place('a', unlocated, { day: '2026-08-01' })])
    expect(total.complete).toBe(false)
    expect(total.missingShared).toContain('Travel')
    expect(tripTotalNote(total)).toMatch(/travel not priced yet/i)
  })

  it('works out per person from the party size', () => {
    const a = priced(durdleDoor)
    const total = tripTotal([place('a', a, { day: '2026-08-01' })])
    expect(total.partySize).toBe(3)
    expect(total.perPersonLowPence).toBe(Math.round((total.totalLowPence as number) / 3))
    expect(total.perPersonHighPence).toBe(Math.round((total.totalHighPence as number) / 3))
  })

  it('matches the single place estimate when a trip has one place', () => {
    const a = priced(durdleDoor)
    const total = tripTotal([place('a', a, { day: '2026-08-01' })])
    expect(total.totalLowPence).toBe(a.totalLowPence)
    expect(total.totalHighPence).toBe(a.totalHighPence)
  })

  it('says so when a trip is empty', () => {
    const total = tripTotal([])
    expect(total.complete).toBe(false)
    expect(total.totalLowPence).toBeNull()
    expect(tripTotalLabel(total)).toBe('No places yet')
  })

  it('says not priced yet when nothing is known', () => {
    const total = tripTotal([place('a', null)])
    expect(tripTotalLabel(total)).toBe('Not priced yet')
  })

  it('adds manual trip lines such as flights on top of place costs', () => {
    const a = priced(durdleDoor)
    const without = tripTotal([place('a', a, { day: '2026-08-01' })])
    const withFlight = tripTotal([place('a', a, { day: '2026-08-01' })], {
      expenses: [
        {
          id: 'e1',
          itineraryId: 't1',
          kind: 'manual',
          category: 'flight',
          label: 'Flights',
          amountLowPence: 40000,
          amountHighPence: 40000,
        },
      ],
    })
    expect(withFlight.totalLowPence).toBe((without.totalLowPence as number) + 40000)
    expect(withFlight.assumptions.join(' ')).toMatch(/flights/i)
  })

  it('adds travel between places without blocking a complete place total', () => {
    const a = priced(durdleDoor)
    const b = priced(lulworth)
    const total = tripTotal(
      [place('a', a, { day: '2026-08-01' }), place('b', b, { day: '2026-08-01' })],
      {
        travelLegKeys: ['a:b'],
        expenses: [
          {
            id: 'leg1',
            itineraryId: 't1',
            kind: 'travel_leg',
            category: 'car',
            label: 'Travel between',
            amountLowPence: 800,
            amountHighPence: 1200,
            fromSavedItemId: 'a',
            toSavedItemId: 'b',
          },
        ],
      }
    )
    expect(total.complete).toBe(true)
    expect(total.unpricedTravelLegKeys).toEqual([])
    expect(total.knownLowPence).toBeGreaterThan(800)
    expect(total.assumptions.join(' ')).toMatch(/travel between places/i)
  })
})
