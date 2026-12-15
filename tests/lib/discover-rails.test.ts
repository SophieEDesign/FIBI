import { describe, expect, it } from 'vitest'
import {
  pickFibiPicks,
  pickForKids,
  pickNearOrPopular,
  pickWorthTheJourney,
} from '@/lib/discover/rails'
import type { DiscoverResult } from '@/lib/discover/types'
import type { CatalogueItem } from '@/lib/discover/types'

function item(partial: Partial<CatalogueItem> & { id: string; title: string }): CatalogueItem {
  return {
    where: 'UK',
    lat: 51,
    lng: 0,
    category: 'day_out',
    summary: 'A nice day',
    schedule: { type: 'permanent' },
    nights: 0,
    transport: ['car'],
    roadEstimateReliable: true,
    adultTicketPence: 1000,
    childTicketPence: null,
    ageRules: { freeUnderAge: 3, adultFromAge: 16 },
    parkingPence: null,
    foodPencePerPersonPerDay: 1500,
    stayPencePerNight: null,
    priceNote: '',
    officialUrl: 'https://example.com',
    ...partial,
  }
}

function result(partial: Partial<CatalogueItem> & { id: string; title: string }): DiscoverResult {
  const catalogue = item(partial)
  return {
    item: catalogue,
    best: {
      mode: 'car',
      input: {} as DiscoverResult['best']['input'],
      estimate: {
        lines: [],
        totalLowPence: null,
        totalHighPence: null,
        knownLowPence: 0,
        knownHighPence: 0,
        complete: false,
        partySize: 2,
        confidence: 'incomplete',
        assumptions: [],
      } as unknown as DiscoverResult['best']['estimate'],
    },
    alternatives: [],
    distance: null,
    verdict: 'no_budget',
    missing: [],
    notes: [],
  }
}

describe('discover rails', () => {
  it('puts featured items first in FIBI Picks', () => {
    const results = [
      result({ id: 'a', title: 'A', featured: false }),
      result({ id: 'b', title: 'B', featured: true }),
      result({ id: 'c', title: 'C', featured: false }),
    ]
    expect(pickFibiPicks(results, 2).map((r) => r.item.id)).toEqual(['b', 'a'])
  })

  it('sorts nearby by road miles when located', () => {
    const results = [
      {
        ...result({ id: 'far', title: 'Far' }),
        distance: { roadMiles: 80, driveMinutes: 120, straightMiles: 70 },
      },
      {
        ...result({ id: 'near', title: 'Near' }),
        distance: { roadMiles: 12, driveMinutes: 25, straightMiles: 10 },
      },
    ]
    expect(pickNearOrPopular(results, true, 2).map((r) => r.item.id)).toEqual(['near', 'far'])
  })

  it('prefers overnight categories for worth the journey', () => {
    const results = [
      result({ id: 'day', title: 'Day', category: 'day_out', nights: 0 }),
      result({ id: 'weekend', title: 'Weekend', category: 'weekend_break', nights: 2 }),
    ]
    expect(pickWorthTheJourney(results, 1).map((r) => r.item.id)).toEqual(['weekend'])
  })

  it('matches kids-friendly copy', () => {
    const results = [
      result({ id: 'quiet', title: 'Quiet gallery', summary: 'Adults only vibe' }),
      result({ id: 'zoo', title: 'City zoo', summary: 'Great for families and kids' }),
    ]
    expect(pickForKids(results, 1).map((r) => r.item.id)).toEqual(['zoo'])
  })
})
