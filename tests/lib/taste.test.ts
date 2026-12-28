import { describe, expect, it } from 'vitest'
import {
  buildTasteProfile,
  diversify,
  isPersonalised,
  isSavedExperience,
  isSeasonal,
  parseTastePreferences,
  rankBoards,
  rankExperiences,
  rankGuides,
  readTastePreferences,
  scoreBoard,
  scoreExperience,
  scoreGuide,
  TASTE_WEIGHTS,
  type TasteSave,
} from '@/lib/discover/taste'
import type { CatalogueItem } from '@/lib/discover/types'
import type { GuideCard } from '@/lib/travel-guides-shared'
import type { ApprovedDirectoryBoard } from '@/types/database'

const NOW = new Date('2026-06-10T12:00:00Z')

function item(id: string, overrides: Partial<CatalogueItem> = {}): CatalogueItem {
  return {
    id,
    slug: id,
    experienceId: `00000000-0000-4000-8000-${id.padEnd(12, '0').slice(0, 12)}`,
    title: `Place ${id}`,
    where: 'Kent',
    lat: 51,
    lng: 0,
    category: 'attraction',
    summary: 'A nice spot.',
    schedule: { type: 'permanent' },
    nights: 0,
    transport: ['car'],
    roadEstimateReliable: true,
    adultTicketPence: 1000,
    childTicketPence: 0,
    ageRules: { freeUnderAge: 3, adultFromAge: 16 },
    parkingPence: null,
    foodPencePerPersonPerDay: 1500,
    stayPencePerNight: null,
    priceNote: '',
    officialUrl: `https://example.com/${id}`,
    featured: false,
    ...overrides,
  }
}

function board(slug: string, overrides: Partial<ApprovedDirectoryBoard> = {}): ApprovedDirectoryBoard {
  return {
    id: slug,
    name: slug,
    public_description: null,
    cover_image_url: null,
    published_at: '2026-01-01',
    public_slug: slug,
    author_name: 'FIBI',
    place_count: 4,
    directory_featured: true,
    primary_city: null,
    ...overrides,
  }
}

function guide(slug: string, overrides: Partial<GuideCard> = {}): GuideCard {
  return {
    id: slug,
    title: `Guide ${slug}`,
    slug,
    excerpt: null,
    destination_name: null,
    city: null,
    country: 'United Kingdom',
    cover_image_url: null,
    featured: false,
    published_at: '2026-01-01',
    updated_at: '2026-01-01',
    ...overrides,
  }
}

const save = (overrides: Partial<TasteSave> = {}): TasteSave => ({
  title: 'Saved thing',
  category: 'Other',
  url: 'https://saved.example/1',
  ...overrides,
})

describe('taste profile', () => {
  const catalogue = [item('a'), item('b', { featured: true })]
  const boards = [board('one'), board('two'), board('three')]

  it('treats no saves and no choices as cold start and keeps directory order', () => {
    const taste = buildTasteProfile({ catalogue, boards, home: { origin_town: 'Kent' } })
    expect(isPersonalised(taste)).toBe(false)
    const empty = buildTasteProfile({ catalogue, boards })
    expect(rankBoards(boards, empty).map((r) => r.item.public_slug)).toEqual(['one', 'two', 'three'])
  })

  it('ignores starter example saves and trips', () => {
    const taste = buildTasteProfile({
      catalogue,
      saves: [save({ is_example: true, location_city: 'Kent', experience_id: catalogue[0].experienceId })],
      trips: [{ id: 't', name: 'Kent weekend', is_example: true }],
    })
    expect(isPersonalised(taste)).toBe(false)
    expect(taste.places.size).toBe(0)
    expect(isSavedExperience(catalogue[0], taste.saved)).toBe(false)
  })
})

describe('category affinity', () => {
  const food = item('food', { category: 'restaurant', where: 'York' })
  const sport = item('sport', { category: 'sport', where: 'Leeds' })

  it('maps legacy Food saves onto restaurants', () => {
    const taste = buildTasteProfile({ catalogue: [food, sport], saves: [save({ category: 'Food' })] })
    const scored = scoreExperience(food, taste, NOW)
    expect(scored.score).toBeGreaterThan(scoreExperience(sport, taste, NOW).score)
    expect(scored.reason).toBe('More food and drink')
  })

  it('uses experience_kind when present', () => {
    const taste = buildTasteProfile({
      catalogue: [food, sport],
      saves: [save({ category: 'Activity', experience_kind: 'sport' })],
    })
    expect(scoreExperience(sport, taste, NOW).score).toBeGreaterThan(scoreExperience(food, taste, NOW).score)
    expect(taste.categories.has('activity')).toBe(false)
  })

  it('weights liked saves above plain ones and visited saves below', () => {
    const weight = (extra: Partial<TasteSave>) =>
      buildTasteProfile({ catalogue: [food], saves: [save({ category: 'Food', ...extra })] }).categories.get('restaurant')!.weight
    expect(weight({ liked: true })).toBe(weight({}) * 2)
    expect(weight({ itinerary_id: 't' })).toBe(weight({}) * 1.5)
    expect(weight({ visited: true })).toBe(weight({}) / 2)
  })
})

describe('region affinity', () => {
  const cornwall = item('eden', { title: 'The Eden Project', where: 'Cornwall' })
  const other = item('other', { where: 'Kent', featured: true })
  const catalogue = [other, cornwall]
  const boards = [
    board('hampshire-adventures', { name: 'Hampshire adventures' }),
    board('cornwall-escapes', { name: 'Cornwall escapes', primary_city: 'Marazion' }),
  ]
  const guides = [guide('mallorca', { destination_name: 'Mallorca', country: 'Spain' }), guide('cw', { destination_name: 'Cornwall' })]
  const saves = [
    save({ title: 'St Ives harbour', location_city: 'St Ives', formatted_address: 'St Ives, Cornwall TR26 1AA' }),
    save({ title: 'Fowey', location_city: 'Cornwall', url: 'https://saved.example/2' }),
    save({ title: 'Padstow', place_name: 'Padstow, Cornwall', url: 'https://saved.example/3' }),
  ]

  it('lifts Cornwall experiences, boards and guides', () => {
    const taste = buildTasteProfile({ catalogue, boards, saves })
    expect(rankExperiences(catalogue, taste, NOW)[0].item.id).toBe('eden')
    const ranked = rankBoards(boards, taste)
    expect(ranked[0].item.public_slug).toBe('cornwall-escapes')
    expect(ranked[0].reason).toBe('Because you saved places in Cornwall')
    expect(rankGuides(guides, taste).map((g) => g.item.slug)).toEqual(['cw'])
    expect(scoreGuide(guides[0], taste).score).toBe(0)
  })

  it('reads a place from a trip name', () => {
    const taste = buildTasteProfile({ catalogue, boards, trips: [{ id: 't', name: 'Cornwall weekend' }] })
    expect(isPersonalised(taste)).toBe(true)
    expect(taste.places.has('cornwall')).toBe(true)
    expect(scoreExperience(cornwall, taste, NOW).reason).toBe('Near your Cornwall plans')
    expect(scoreBoard(boards[1], taste, 'Cornwall').score).toBeGreaterThan(0)
  })

  it('names the saved place behind a pick', () => {
    const taste = buildTasteProfile({ catalogue, saves: [save({ title: 'Mousehole', location_city: 'Cornwall' })] })
    expect(scoreExperience(cornwall, taste, NOW).reason).toBe('Because you saved Mousehole')
  })
})

describe('already-saved exclusion', () => {
  const a = item('alpha', { title: 'Alpha Tower' })
  const b = item('beta', { title: 'Beta Hall' })
  const catalogue = [a, b]
  const excluded = (row: TasteSave) => isSavedExperience(a, buildTasteProfile({ catalogue, saves: [row] }).saved)

  it('matches the experience UUID even though the catalogue id is the slug', () => {
    const taste = buildTasteProfile({ catalogue, saves: [save({ experience_id: a.experienceId })] })
    expect(isSavedExperience(a, taste.saved)).toBe(true)
    expect(rankExperiences(catalogue, taste, NOW).map((r) => r.item.id)).not.toContain('alpha')
  })

  it('falls back to URL, title and slug', () => {
    expect(excluded(save({ url: a.officialUrl }))).toBe(true)
    expect(excluded(save({ official_url: `${a.officialUrl}/` }))).toBe(true)
    expect(excluded(save({ title: '  alpha   tower ' }))).toBe(true)
    expect(excluded(save({ url: 'https://fibi.world/discover/alpha' }))).toBe(true)
    expect(excluded(save({ title: 'Alpha Tower', visited: true }))).toBe(true)
    expect(excluded(save())).toBe(false)
  })

  it('does not hide another experience that shares a URL', () => {
    const c = item('gamma', { officialUrl: a.officialUrl })
    const taste = buildTasteProfile({
      catalogue: [a, c],
      saves: [save({ experience_id: a.experienceId, url: a.officialUrl })],
    })
    expect(isSavedExperience(a, taste.saved)).toBe(true)
    expect(isSavedExperience(c, taste.saved)).toBe(false)
  })
})

describe('explicit choices', () => {
  const coast = item('coast', { title: 'Seafront stroll', where: 'Dorset', tags: ['coast'] })
  const nature = item('woods', { title: 'Forest walk', where: 'Hampshire', category: 'day_out' })
  const concert = item('gig', { title: 'Arena night', where: 'London', category: 'concert', featured: true })
  const catalogue = [concert, coast, nature]

  it('personalises from a single chip with no saves', () => {
    const taste = buildTasteProfile({ catalogue, chips: ['coast_nature'] })
    expect(isPersonalised(taste)).toBe(true)
    const ranked = rankExperiences(catalogue, taste, NOW)
    expect(ranked.slice(0, 2).map((r) => r.item.id).sort()).toEqual(['coast', 'woods'])
    expect(ranked[0].reason).toBe('Because you like coast and nature')
  })

  it('boosts choices without erasing what was saved', () => {
    const saves = [
      save({ title: 'Gig one', experience_kind: 'concert', location_city: 'London' }),
      save({ title: 'Gig two', experience_kind: 'concert', location_city: 'London', url: 'https://saved.example/2' }),
    ]
    const without = buildTasteProfile({ catalogue, saves })
    const withChip = buildTasteProfile({ catalogue, saves, chips: ['coast_nature'] })
    expect(scoreExperience(coast, withChip, NOW).score).toBe(scoreExperience(coast, without, NOW).score + TASTE_WEIGHTS.chip)
    expect(rankExperiences(catalogue, withChip, NOW)[0].item.id).toBe('gig')
  })

  it('reorders boards for a chip', () => {
    const boards = [
      board('your-2027-festival-bucket-list', { name: 'Your 2027 festival bucket list' }),
      board('discover-the-dorset-coast', { name: 'Discover the Dorset coast' }),
    ]
    const taste = buildTasteProfile({ catalogue, boards, chips: ['coast_nature'] })
    expect(rankBoards(boards, taste)[0].item.public_slug).toBe('discover-the-dorset-coast')
  })
})

describe('seasonal boost', () => {
  const taste = buildTasteProfile({ catalogue: [], chips: ['hidden_gems'] })

  it('boosts fixed events in the next 60 days', () => {
    const soon = item('soon', { schedule: { type: 'fixed', start: '2026-07-20', end: '2026-07-22' } })
    const later = item('later', { schedule: { type: 'fixed', start: '2026-10-01', end: null } })
    const past = item('past', { schedule: { type: 'fixed', start: '2026-05-01', end: '2026-05-02' } })
    expect(scoreExperience(soon, taste, NOW)).toMatchObject({ score: TASTE_WEIGHTS.seasonal, reason: 'Coming up soon' })
    expect(isSeasonal(later, NOW)).toBe(false)
    expect(isSeasonal(past, NOW)).toBe(false)
  })

  it('boosts recurring experiences this month or next', () => {
    const rec = (months: number[]) => item('r', { schedule: { type: 'recurring', note: '', months } })
    expect(isSeasonal(rec([6]), NOW)).toBe(true)
    expect(isSeasonal(rec([7]), NOW)).toBe(true)
    expect(isSeasonal(rec([9]), NOW)).toBe(false)
    expect(isSeasonal(rec([1]), new Date('2026-12-28T00:00:00Z'))).toBe(true)
  })
})

describe('diversity and ordering', () => {
  it('caps items from one place or category', () => {
    const rows = [
      ...Array.from({ length: 5 }, (_, i) => ({ item: item(`l${i}`, { where: 'London', category: 'restaurant' }) })),
      { item: item('x', { where: 'York', category: 'event' }) },
      { item: item('y', { where: 'Bath', category: 'sport' }) },
    ]
    const picked = diversify(rows, 5)
    expect(picked.filter((r) => r.item.where === 'London')).toHaveLength(3)
    expect(picked).toHaveLength(5)
  })

  it('relaxes the cap when there are too few others', () => {
    const rows = Array.from({ length: 5 }, (_, i) => ({ item: item(`l${i}`, { where: 'London' }) }))
    expect(diversify(rows, 5)).toHaveLength(5)
  })

  it('uses featured only to break ties', () => {
    const plain = item('plain', { where: 'A1' })
    const star = item('star', { where: 'B1', featured: true })
    const taste = buildTasteProfile({ catalogue: [plain, star], chips: ['day_out'] })
    expect(rankExperiences([plain, star], taste, NOW).map((r) => r.item.id)).toEqual(['star', 'plain'])
  })
})

describe('taste preference validation', () => {
  it('accepts known chips and removes duplicates', () => {
    expect(parseTastePreferences({ chips: ['day_out', 'day_out', 'relaxing'] })).toEqual({
      ok: true,
      chips: ['day_out', 'relaxing'],
    })
    expect(parseTastePreferences({ chips: [] })).toEqual({ ok: true, chips: [] })
  })

  it('rejects unknown chips and more than six', () => {
    expect(parseTastePreferences({ chips: ['nope'] }).ok).toBe(false)
    expect(parseTastePreferences({ chips: 'day_out' }).ok).toBe(false)
    expect(parseTastePreferences(null).ok).toBe(false)
    const seven = ['day_out', 'weekend_escape', 'food_drink', 'coast_nature', 'city_break', 'family_days', 'relaxing']
    expect(parseTastePreferences({ chips: seven }).ok).toBe(false)
    expect(parseTastePreferences({ chips: seven.slice(0, 6) }).ok).toBe(true)
  })

  it('reads stored values leniently', () => {
    expect(readTastePreferences({ chips: ['relaxing', 'old'] })).toEqual(['relaxing'])
    expect(readTastePreferences(null)).toEqual([])
  })
})
