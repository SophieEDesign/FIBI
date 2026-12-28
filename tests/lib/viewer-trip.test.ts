import { describe, expect, it, vi } from 'vitest'
import { defaultViewerOptions, estimateViewerTrip, toViewerPlaces } from '@/lib/costing/viewer-trip'
import type { CanonicalExperienceCostBaseline } from '@/lib/experiences/mappers'

const baseline: CanonicalExperienceCostBaseline = {
  experienceId: 'exp-1',
  occurrenceId: null,
  name: 'Museum',
  category: 'attraction',
  experienceType: 'venue',
  defaultNights: 0,
  adultTicketPence: 1000,
  childTicketPence: 500,
  ageRules: { freeUnderAge: 5, adultFromAge: 16 },
  parkingPence: 400,
  foodPencePerPersonPerDay: 1500,
  stayPencePerNight: null,
  extraSpendPence: null,
  priceNote: null,
  priceVerifiedAt: null,
}

vi.mock('@/lib/discover/locate', () => ({
  locateOrigin: vi.fn(async () => ({ label: 'SO50 9RE', lat: 50.97, lng: -1.35 })),
}))
vi.mock('@/lib/experiences/repository', () => ({
  fetchCanonicalBaselines: vi.fn(async (keys: string[]) => new Map(keys.map((k) => [k, baseline]))),
}))

import { POST } from '@/app/api/trips/personalise-cost/route'
import { fetchCanonicalBaselines } from '@/lib/experiences/repository'

const origin = { label: 'SO50 9RE', lat: 50.97, lng: -1.35 }
const places = toViewerPlaces([
  { id: 'a', title: 'Café', latitude: 51.5, longitude: -0.1 },
  { id: 'b', title: 'Museum', latitude: 51.52, longitude: -0.08 },
])

describe('viewer trip estimate', () => {
  it('leaves unknown prices open until the viewer fills them in', () => {
    const start = estimateViewerTrip(places, origin, {}, defaultViewerOptions())
    expect(start.total.complete).toBe(false)
    expect(start.total.unpricedPlaceIds).toEqual(['a', 'b'])

    const done = estimateViewerTrip(places, origin, {}, {
      ...defaultViewerOptions(),
      travelGroupPence: 2000,
      parkingPence: 500,
      foodPencePerPersonPerDay: 1000,
      places: { a: { adultPence: 0, childPence: null }, b: { adultPence: 1500, childPence: null } },
      legs: { 'a:b': 300 },
    })
    expect(done.total.complete).toBe(true)
    expect(done.total.totalLowPence).toBe(2000 + 500 + 2000 + 3000 + 300)
    const sum = Object.values(done.total.breakdown).reduce((s, l) => s + (l?.lowPence ?? 0), 0)
    expect(sum).toBe(done.total.knownLowPence)
  })

  it('uses directory prices and lets the viewer replace them', () => {
    const listed = estimateViewerTrip(places, origin, { b: baseline }, defaultViewerOptions(2, [3, 8]))
    expect(listed.places[1].fromDirectory).toBe(true)
    expect(listed.places[1].group).not.toBeNull()
    expect(listed.usesAgeRules).toBe(true)
    expect(listed.defaults.parkingPence).toBe(400)

    const changed = estimateViewerTrip(places, origin, { b: baseline }, {
      ...defaultViewerOptions(2),
      places: { b: { adultPence: 2000, childPence: null } },
    })
    expect(changed.places[1].group).toEqual({ lowPence: 4000, highPence: 4000 })
  })

  it('switches transport and drops parking off a train trip', () => {
    const train = estimateViewerTrip(places, origin, {}, { ...defaultViewerOptions(2, [8]), transport: 'train' })
    const fare = train.defaults.adultFarePence as number
    expect(fare).toBeGreaterThan(0)
    expect(train.total.missingShared).not.toContain('Parking')

    const own = estimateViewerTrip(places, origin, {}, {
      ...defaultViewerOptions(2, [8]),
      transport: 'coach',
      adultFarePence: 3000,
      childFarePence: 1000,
    })
    expect(own.total.breakdown.travel).toEqual({ lowPence: 7000, highPence: 7000 })
  })

  it('does not ask for admission at a stay', () => {
    const stay = toViewerPlaces([{ id: 's', title: 'Inn', latitude: 51.5, longitude: -0.1, experience_kind: 'stay' }])
    const trip = estimateViewerTrip(stay, origin, {}, { ...defaultViewerOptions(), stayPencePerNight: 10000 })
    expect(trip.hasStay).toBe(true)
    expect(trip.total.unpricedPlaceIds).toEqual([])
    expect(trip.total.breakdown.accommodation?.lowPence).toBe(20000)
  })

  it('loads directory prices for public boards by slug', async () => {
    const request = new Request('http://localhost/api/trips/personalise-cost', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'SO50 9RE', adults: 2, places: [{ ...places[1], experience_slug: 'museum' }] }),
    })
    const res = await POST(request as any)
    expect(res.status).toBe(200)
    expect(fetchCanonicalBaselines).toHaveBeenCalledWith(['museum'])
    const data = await res.json()
    expect(data.origin).toEqual(origin)
    expect(data.baselines.b.adultTicketPence).toBe(1000)
    expect(data.complete).toBe(true)
  })
})
