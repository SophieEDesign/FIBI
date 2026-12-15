import { describe, expect, it } from 'vitest'
import { priceItem } from '@/lib/discover/afford'
import { CATALOGUE, getCatalogueItem } from '@/lib/discover/catalogue'
import { formatPriceRange } from '@/lib/costing/currency'
import type { DiscoverQuery } from '@/lib/discover/types'

const EASTLEIGH_FAMILY: DiscoverQuery = {
  origin: { lat: 50.9697, lng: -1.3504 },
  originLabel: 'Eastleigh',
  originSource: 'typed',
  adults: 1,
  childAges: [8, 5],
  budgetPence: null,
  categories: [],
  stay: 'any',
  maxMiles: null,
  maxMinutes: null,
  month: null,
}

describe('displayed cost rows add up to the displayed total', () => {
  it('Longleat example on the home page', () => {
    const e = priceItem(getCatalogueItem('longleat')!, EASTLEIGH_FAMILY).best.estimate
    const counted = e.lines.filter((l) => l.complete && !l.optional && l.lowPence != null)
    const lowRows = counted.reduce((sum, l) => sum + l.lowPence!, 0)
    const highRows = counted.reduce((sum, l) => sum + l.highPence!, 0)
    expect(e.totalLowPence).toBe(lowRows)
    expect(e.totalHighPence).toBe(highRows)
    expect(formatPriceRange(e.totalLowPence!, e.totalHighPence!)).toBe(
      `£${lowRows / 100} to £${highRows / 100}`
    )
  })

  it('every estimated row is whole pounds, for every catalogue item', () => {
    for (const item of CATALOGUE) {
      const e = priceItem(item, EASTLEIGH_FAMILY).best.estimate
      for (const l of e.lines) {
        if (l.status !== 'estimated' || l.lowPence == null || l.highPence == null) continue
        expect(l.lowPence % 100, `${item.id} ${l.key} low`).toBe(0)
        expect(l.highPence % 100, `${item.id} ${l.key} high`).toBe(0)
      }
    }
  })
})
