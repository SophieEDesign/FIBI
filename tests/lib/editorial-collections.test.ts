import { describe, expect, it } from 'vitest'
import { EDITORIAL_COLLECTIONS } from '@/lib/experiences/editorial-collections'

function collection(slug: string) {
  const def = EDITORIAL_COLLECTIONS.find((c) => c.slug === slug)
  if (!def) throw new Error(`Missing collection ${slug}`)
  return def
}

function exp(overrides: Partial<Parameters<(typeof EDITORIAL_COLLECTIONS)[number]['matches']>[0]> = {}) {
  return {
    slug: 'example',
    region: null,
    city: null,
    country_code: 'GB',
    category: 'day_out',
    tags: [] as string[],
    start_date: null,
    schedule_type: 'permanent',
    ...overrides,
  }
}

describe('editorial collections', () => {
  it('includes the three newer destination and garden boards', () => {
    expect(EDITORIAL_COLLECTIONS.map((c) => c.slug)).toEqual(
      expect.arrayContaining(['north-wales-escapes', 'scotland-escapes', 'uk-gardens-and-slow-weekends'])
    )
  })

  it('puts North Wales places on the North Wales board and leaves Pembrokeshire off', () => {
    const board = collection('north-wales-escapes')
    expect(board.matches(exp({ slug: 'cwm-idwal', region: 'Gwynedd' }))).toBe(true)
    expect(board.matches(exp({ slug: 'snowdonia-walk', region: null }))).toBe(true)
    expect(board.matches(exp({ slug: 'south-stack', region: 'Anglesey' }))).toBe(true)
    expect(board.matches(exp({ slug: 'portmeirion-hotel', region: 'Gwynedd', category: 'places_to_stay' }))).toBe(false)
    expect(board.matches(exp({ slug: 'pembrokeshire-camping', region: null, category: 'weekend_break' }))).toBe(false)
  })

  it('puts Scottish places on the Scotland board and skips undated events and stays', () => {
    const board = collection('scotland-escapes')
    expect(board.matches(exp({ slug: 'glencoe', region: 'Highland' }))).toBe(true)
    expect(board.matches(exp({ slug: 'edinburgh-weekend', region: null, category: 'weekend_break' }))).toBe(true)
    expect(board.matches(exp({ slug: 'edinburgh-fringe', region: null, category: 'festival', start_date: '2027-08-06' }))).toBe(
      true
    )
    expect(board.matches(exp({ slug: 'edinburgh-hogmanay', region: 'Edinburgh', category: 'event' }))).toBe(false)
    expect(board.matches(exp({ slug: 'the-witchery-by-the-castle', region: 'Scotland', category: 'places_to_stay' }))).toBe(
      false
    )
  })

  it('fills the gardens board with UK gardens and slower weekends', () => {
    const board = collection('uk-gardens-and-slow-weekends')
    expect(board.matches(exp({ slug: 'kew-gardens', region: 'London', category: 'attraction' }))).toBe(true)
    expect(board.matches(exp({ slug: 'stourhead', region: 'Wiltshire', category: 'attraction' }))).toBe(true)
    expect(board.matches(exp({ slug: 'cotswolds-village', category: 'day_out' }))).toBe(true)
    expect(board.matches(exp({ slug: 'the-newt-in-somerset', region: 'Somerset', category: 'places_to_stay' }))).toBe(true)
    expect(board.matches(exp({ slug: 'sky-garden', region: 'London', category: 'attraction', tags: ['views'] }))).toBe(false)
    expect(board.matches(exp({ slug: 'keukenhof', country_code: 'NL', tags: ['garden'] }))).toBe(false)
  })
})
