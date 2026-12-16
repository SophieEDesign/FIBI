import { describe, expect, it } from 'vitest'
import { scoreCatalogueItem, type ForYouSignals } from '@/lib/discover/for-you'
import type { CatalogueItem } from '@/lib/discover/types'

function item(overrides: Partial<CatalogueItem> = {}): CatalogueItem {
  return {
    id: 'a',
    title: 'Coastal walk',
    where: 'Dorset',
    lat: 50.7,
    lng: -2.2,
    category: 'day_out',
    summary: 'A calm path',
    schedule: { type: 'permanent' },
    nights: 0,
    transport: ['car'],
    roadEstimateReliable: true,
    adultTicketPence: 0,
    childTicketPence: 0,
    ageRules: { freeUnderAge: 3, adultFromAge: 16 },
    parkingPence: null,
    foodPencePerPersonPerDay: 1500,
    stayPencePerNight: null,
    priceNote: '',
    officialUrl: 'https://example.com',
    featured: false,
    ...overrides,
  }
}

describe('for-you scoring', () => {
  it('boosts matching city and category signals', () => {
    const signals: ForYouSignals = {
      categories: new Map([['day_out', 2]]),
      tags: new Map(),
      cities: new Map([['dorset', 3]]),
      regions: new Map(),
      savedExperienceIds: new Set(),
      signalCount: 5,
    }
    const score = scoreCatalogueItem(item(), signals)
    expect(score).toBeGreaterThan(10)
  })

  it('demotes already saved experiences', () => {
    const signals: ForYouSignals = {
      categories: new Map(),
      tags: new Map(),
      cities: new Map(),
      regions: new Map(),
      savedExperienceIds: new Set(['a']),
      signalCount: 3,
    }
    expect(scoreCatalogueItem(item(), signals)).toBe(-1)
  })
})
