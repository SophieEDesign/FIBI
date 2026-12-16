import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { TravelProfile } from '@/lib/travel-profile'
import type { SavedItem } from '@/types/database'

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
    createElement('a', { href, ...rest }, children as never),
}))

import TripCostSummary from '@/components/TripCostSummary'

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

function item(id: string, title: string, lat: number, lng: number): SavedItem {
  return {
    id,
    user_id: 'u1',
    url: `https://example.com/${id}`,
    platform: 'Web',
    title,
    description: null,
    thumbnail_url: null,
    screenshot_url: null,
    location_country: null,
    location_city: null,
    place_name: null,
    place_id: null,
    latitude: lat,
    longitude: lng,
    formatted_address: null,
    category: null,
    notes: null,
    planned_date: null,
    itinerary_id: 't1',
    trip_position: 1,
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  }
}

const places = [item('a', 'Durdle Door', 50.6229, -2.2769), item('b', 'Lulworth Cove', 50.6199, -2.2491)]

function render(props: Partial<Parameters<typeof TripCostSummary>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(TripCostSummary, {
      places,
      profile,
      profileChecked: true,
      scenarios: {},
      defaultOpen: true,
      ...props,
    })
  )
}

describe('TripCostSummary', () => {
  it('does not show a total when ticket prices are missing, and asks for them', () => {
    const html = render()
    expect(html).toMatch(/Cost for this trip/)
    expect(html).not.toMatch(/a person/)
    expect(html).toMatch(/Estimate my visit/)
    expect(html).not.toMatch(/href="\/item\/a#cost"/)
    expect(html).toMatch(/2 places need a price/)
  })

  it('shows the full total and per-person amount once every price is known', () => {
    const scenarios = Object.fromEntries(
      places.map((p) => [
        p.id,
        {
          inputs: {
            party: { adults: 2, childAges: [8] },
            nights: 0,
            transport: 'car' as const,
            distanceIsReturn: false,
            distanceMiles: 60,
            routeSource: 'manual' as const,
            fuelType: 'petrol' as const,
            imperialMpg: 45,
            kwhPer100km: null,
            fuelPricePencePerLitre: 145,
            electricityPricePencePerKwh: null,
            vehicles: 1,
            parkingPence: 600,
            tollsPence: null,
            adultTicketPence: 1000,
            childTicketPence: 500,
            foodMode: 'allowance' as const,
            foodPencePerPersonPerDay: 1500,
            foodGroupTotalPence: null,
            rooms: null,
            accommodationPencePerNight: null,
          },
        },
      ])
    )
    const html = render({ scenarios })
    expect(html).toMatch(/a person, for 3 people/)
    expect(html).not.toMatch(/priced so far/)
    expect(html).toMatch(/How this is worked out/)
    expect(html).toMatch(/Durdle Door/)
    expect(html).not.toMatch(/Estimate my visit/)
    expect(html).toMatch(/£/)
  })

  it('asks for a starting point when there is no travel profile', () => {
    const html = render({ profile: null })
    expect(html).toMatch(/Add your starting point/)
    expect(html).toMatch(/href="\/profile"/)
  })

  it('shows nothing for an empty trip', () => {
    expect(render({ places: [] })).toBe('')
  })

  it('offers to add a trip cost when an itinerary is selected', () => {
    const html = render({ itineraryId: 't1' })
    expect(html).toMatch(/Add a cost/)
    expect(html).toMatch(/Travel between places/)
  })

  it('starts collapsed so cost is not the main focus', () => {
    const html = render({ defaultOpen: false })
    expect(html).toMatch(/Cost for this trip/)
    expect(html).not.toMatch(/Estimate my visit/)
    expect(html).not.toMatch(/Add a cost/)
  })
})
