import { existsSync } from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { discover } from '@/lib/discover/afford'
import { CATALOGUE } from '@/lib/discover/catalogue'
import {
  ADVENTURE_PANELS,
  coverForExperience,
  HERO_IDS,
  MOOD_TILES,
  pickHomepageTeasers,
  SEASON_TILES,
} from '@/lib/discover/editorial-images'
import { activeFilters, discoverHref } from '@/lib/discover/quick-filters'
import { quickFilterDefaults } from '@/lib/discover/search-defaults'
import { matchesSeason, parseSeason, type Season } from '@/lib/discover/seasons'
import type { CatalogueItem, DiscoverQuery } from '@/lib/discover/types'

const item = (overrides: Partial<CatalogueItem>): CatalogueItem => ({
  ...CATALOGUE[0],
  id: 'example',
  schedule: { type: 'permanent' },
  tags: [],
  occurrences: undefined,
  ...overrides,
})

describe('season filter', () => {
  it('reads known seasons only', () => {
    expect(parseSeason('Winter')).toBe('winter')
    expect(parseSeason('monsoon')).toBeNull()
    expect(parseSeason(undefined)).toBeNull()
  })

  it('matches seasonal tags, short runs and curated picks', () => {
    expect(matchesSeason(item({ tags: ['Winter walks'] }), 'winter')).toBe(true)
    expect(matchesSeason(item({ tags: ['springboard'] }), 'spring')).toBe(false)
    expect(matchesSeason(item({ schedule: { type: 'fixed', start: '2027-05-01', end: '2027-05-03' } }), 'spring')).toBe(true)
    expect(matchesSeason(item({ schedule: { type: 'recurring', note: '', months: [11, 12, 1] } }), 'winter')).toBe(true)
    expect(matchesSeason(item({ schedule: { type: 'recurring', note: '', months: [8] } }), 'winter')).toBe(false)
    expect(matchesSeason(item({ schedule: { type: 'recurring', note: '', months: [8, 9, 10, 11, 12, 1, 2, 3, 4, 5] } }), 'winter')).toBe(false)
    expect(matchesSeason(item({ id: 'bath-weekend' }), 'winter')).toBe(true)
    expect(matchesSeason(item({ id: 'durdle-door' }), 'winter')).toBe(false)
  })

  it('gives every season its own results', () => {
    const query = {
      origin: null,
      originLabel: '',
      originSource: null,
      adults: 2,
      childAges: [],
      budgetPence: null,
      categories: [],
      stay: 'any',
      maxMiles: null,
      maxMinutes: null,
      month: null,
    } as DiscoverQuery
    for (const season of ['winter', 'spring', 'summer'] as Season[]) {
      const results = discover({ ...query, season }, CATALOGUE).results
      expect(results.length).toBeGreaterThan(3)
      expect(results.length).toBeLessThan(CATALOGUE.length)
    }
  })

  it('keeps the season and offers a removable chip', () => {
    expect(activeFilters({ season: 'spring' })).toEqual([{ key: 'season', label: 'Spring', href: '/discover' }])
    expect(discoverHref({ season: 'summer' }, { free: '1' })).toContain('season=summer')
    expect(quickFilterDefaults((key) => (key === 'season' ? 'winter' : '')).season).toBe('winter')
  })
})

describe('homepage imagery', () => {
  const tiles = [...MOOD_TILES, ...SEASON_TILES, ...ADVENTURE_PANELS]

  it('uses a different photo for every tile', () => {
    const photos = tiles.map((tile) => tile.image.src)
    expect(new Set(photos).size).toBe(photos.length)
    for (const src of photos) expect(existsSync(path.join('public', src)), src).toBe(true)
  })

  it('links season tiles to the season filter', () => {
    const hrefs = SEASON_TILES.map((tile) => tile.href)
    expect(hrefs).toEqual(
      expect.arrayContaining(['/discover?season=winter', '/discover?season=spring', '/discover?season=summer'])
    )
  })

  it('skips hero items and photos already on the page', () => {
    const teasers = pickHomepageTeasers(CATALOGUE)
    expect(teasers).toHaveLength(6)
    const taken = new Set(tiles.map((tile) => tile.image.src))
    for (const teaser of teasers) {
      expect(HERO_IDS).not.toContain(teaser.id)
      const src = coverForExperience(teaser).src
      expect(taken.has(src), src).toBe(false)
      taken.add(src)
    }
  })
})
