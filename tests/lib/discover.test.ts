import { describe, expect, it } from 'vitest'
import { CATALOGUE } from '@/lib/discover/catalogue'
import { discover, priceItem, seasonMultiplier } from '@/lib/discover/afford'
import { parseChildAges, parseMonth } from '@/lib/discover/parse'
import type { CatalogueItem, DiscoverQuery } from '@/lib/discover/types'
import { activeFilters, discoverHref, listPlaceOptions, matchesPlace, quickFilterChips } from '@/lib/discover/quick-filters'
import { curatedRegionsForExperience } from '@/lib/discover/regions'
import { relatedBoards, relatedExperiences, relatedGuides } from '@/lib/discover/related'

const eastleigh = { lat: 50.9697, lng: -1.3504 }

function query(overrides: Partial<DiscoverQuery> = {}): DiscoverQuery {
  return {
    origin: eastleigh,
    originLabel: 'Eastleigh',
    originSource: 'typed',
    adults: 1,
    childAges: [8, 5],
    budgetPence: 15000,
    categories: [],
    stay: 'any',
    maxMiles: null,
    maxMinutes: null,
    month: null,
    ...overrides,
  }
}

describe('discover', () => {
  it('has no fixed-date events with invented dates', () => {
    expect(CATALOGUE.filter((i) => i.schedule.type === 'fixed')).toHaveLength(0)
  })

  it('prices a day out as an estimated range, never one exact number', () => {
    const durdle = CATALOGUE.find((i) => i.id === 'durdle-door')!
    const result = priceItem(durdle, query())
    expect(result.best.estimate.complete).toBe(true)
    expect(result.best.estimate.confidence).toBe('estimated')
    expect(result.best.estimate.totalLowPence!).toBeLessThan(result.best.estimate.totalHighPence!)
    expect(result.best.estimate.lines.every((l) => l.status !== 'live')).toBe(true)
  })

  it('never calls an incomplete price affordable', () => {
    const concert = CATALOGUE.find((i) => i.id === 'o2-concert')!
    const result = priceItem(concert, query({ budgetPence: 1_000_000 }))
    expect(result.best.estimate.complete).toBe(false)
    expect(result.best.estimate.totalLowPence).toBeNull()
    expect(result.verdict).toBe('might_fit')
    expect(result.missing).toContain('Tickets')
  })

  it('keeps a Channel crossing as a missing cost', () => {
    const paris = CATALOGUE.find((i) => i.id === 'disneyland-paris')!
    const result = priceItem(paris, query({ budgetPence: 1_000_000 }))
    expect(result.verdict).toBe('might_fit')
    expect(result.missing).toContain('Channel crossing')
  })

  it('marks something over budget when the known part already exceeds it', () => {
    const paris = CATALOGUE.find((i) => i.id === 'disneyland-paris')!
    const result = priceItem(paris, query({ budgetPence: 5000 }))
    expect(result.verdict).toBe('over')
  })

  it('separates fits, borderline and over for a day trip budget', () => {
    const res = discover(query({ stay: 'day', budgetPence: 6000 }))
    const verdicts = new Set(res.results.map((r) => r.verdict))
    expect(verdicts.has('fits') || verdicts.has('borderline')).toBe(true)
    for (const r of res.results.filter((x) => x.verdict === 'fits')) {
      expect(r.best.estimate.totalHighPence!).toBeLessThanOrEqual(6000)
    }
    // fits sort before might_fit and over
    const order = res.results.map((r) => r.verdict)
    expect(order.indexOf('over')).toBeGreaterThan(order.lastIndexOf('fits'))
  })

  it('filters by stay, category and distance', () => {
    expect(discover(query({ stay: 'day' })).results.every((r) => r.item.nights === 0)).toBe(true)
    expect(discover(query({ stay: 'overnight' })).results.every((r) => r.item.nights > 0)).toBe(true)
    expect(
      discover(query({ categories: ['festival'] })).results.every((r) => r.item.category === 'festival')
    ).toBe(true)
    const near = discover(query({ maxMiles: 60 }))
    for (const r of near.results) if (r.distance) expect(r.distance.roadMiles).toBeLessThanOrEqual(60)
  })

  it('hides recurring events outside their months', () => {
    const july = discover(query({ month: 7, categories: ['festival', 'event'] }))
    expect(july.results.find((r) => r.item.id === 'winter-wonderland')).toBeUndefined()
    const august = discover(query({ month: 8, categories: ['festival'] }))
    expect(august.results.find((r) => r.item.id === 'edinburgh-fringe')).toBeDefined()
    expect(july.hiddenByDate).toBeGreaterThan(0)
  })

  it('raises stay prices in the school summer holidays', () => {
    expect(seasonMultiplier(8)).toBeGreaterThan(seasonMultiplier(3))
    const bath = CATALOGUE.find((i) => i.id === 'bath-weekend')!
    const spring = priceItem(bath, query({ month: 3 })).best.estimate.totalLowPence!
    const august = priceItem(bath, query({ month: 8 })).best.estimate.totalLowPence!
    expect(august).toBeGreaterThan(spring)
  })

  it('offers a train price for a London day and picks the cheaper complete option', () => {
    const wb = CATALOGUE.find((i) => i.id === 'warner-studio-tour')!
    const result = priceItem(wb, query({ origin: { lat: 51.4543, lng: -0.9781 } }))
    const modes = [result.best.mode, ...result.alternatives.map((a) => a.mode)]
    expect(modes).toContain('car')
    expect(modes).toContain('train')
    for (const alt of result.alternatives) {
      if (alt.estimate.complete && result.best.estimate.complete) {
        expect(alt.estimate.totalHighPence!).toBeGreaterThanOrEqual(result.best.estimate.totalHighPence!)
      }
    }
  })

  it('without a starting point nothing is priced as complete', () => {
    const res = discover(query({ origin: null }))
    expect(res.located).toBe(false)
    expect(res.results.some((r) => r.item.transport.includes('car') && r.best.estimate.complete)).toBe(false)
  })

  it('parses child ages and months safely', () => {
    expect(parseChildAges('5, 8 ,x,40')).toEqual([5, 8])
    expect(parseMonth('2026-08')).toBe(8)
    expect(parseMonth('any')).toBeNull()
    expect(parseMonth('13')).toBeNull()
  })

  it('matches free-text search against titles, places and category words', () => {
    const bare = query({ origin: null, budgetPence: null })
    const festivals = discover({ ...bare, textQuery: 'festivals' })
    expect(festivals.results.length).toBeGreaterThan(0)
    expect(festivals.results.every((r) => r.item.category === 'festival' || /festival/i.test(r.item.title))).toBe(
      true
    )

    const daysOut = discover({ ...bare, textQuery: 'days out' })
    expect(daysOut.results.some((r) => r.item.category === 'day_out')).toBe(true)

    const food = discover({ ...bare, textQuery: 'food' })
    expect(food.results.some((r) => r.item.category === 'restaurant')).toBe(true)

    const getaways = discover({ ...bare, textQuery: 'getaways' })
    expect(getaways.results.every((r) => r.item.nights > 0)).toBe(true)

    const bath = discover({ ...bare, textQuery: 'bath' })
    expect(bath.results.some((r) => /bath/i.test(r.item.title))).toBe(true)
  })
})

describe('discover quick filters', () => {
  const base = CATALOGUE[0]
  const make = (id: string, overrides: Partial<CatalogueItem>): CatalogueItem => ({
    ...base,
    id,
    title: id,
    schedule: { type: 'permanent' },
    adultTicketPence: 1200,
    priceStatus: 'estimated',
    ...overrides,
  })
  const items = [
    make('eden', { where: 'Cornwall' }),
    make('free', { where: 'Dorset', adultTicketPence: 0 }),
    make('status-free', { where: 'Kent', adultTicketPence: null, priceStatus: 'free' }),
    make('kids', { where: 'Newquay', region: 'Cornwall', familyFriendly: true }),
    make('tagged', { where: 'York', tags: ['family'] }),
    make('grown', { where: 'Bath', adultsOnly: true }),
  ]
  const ids = (overrides: Partial<DiscoverQuery>) =>
    discover(query({ origin: null, budgetPence: null, ...overrides }), items).results.map((r) => r.item.id).sort()

  it('filters by place across where, city and region', () => {
    expect(ids({ place: 'cornwall' })).toEqual(['eden', 'kids'])
    expect(ids({ place: 'nowhere' })).toEqual([])
  })

  it('maps locality aliases onto curated regions and keeps unmatched places in the feed', () => {
    const bodelva = make('bodelva-only', { where: 'Bodelva', city: 'Bodelva', region: null, country: 'United Kingdom' })
    const northWales = make('snowdon', { where: 'North Wales', country: 'United Kingdom' })
    const pembroke = make('pembroke', { where: 'Wales', city: 'Pembrokeshire', country: 'United Kingdom' })
    const faroe = make('froyar', {
      where: 'Tórshavn, Faroe Islands',
      city: 'Tórshavn',
      region: 'Faroe Islands',
      country: 'Faroe Islands',
    })
    const france = make('disney', { where: 'France', city: 'Marne-la-Vallée', country: 'France' })
    const kent = make('kent', { where: 'Kent', country: 'United Kingdom' })
    const catalogue = [bodelva, northWales, pembroke, faroe, france, kent]

    expect(curatedRegionsForExperience(bodelva)).toEqual(['cornwall'])
    expect(matchesPlace(bodelva, 'cornwall')).toBe(true)
    expect(matchesPlace(bodelva, 'bodelva')).toBe(true)
    expect(matchesPlace(northWales, 'wales')).toBe(true)
    expect(matchesPlace(northWales, 'north-wales')).toBe(true)
    expect(matchesPlace(pembroke, 'wales')).toBe(true)
    expect(matchesPlace(pembroke, 'north-wales')).toBe(false)
    expect(matchesPlace(faroe, 'faroe-islands')).toBe(true)
    expect(matchesPlace(france, 'france')).toBe(true)
    expect(matchesPlace(kent, 'cornwall')).toBe(false)

    const unfiltered = discover(query({ origin: null, budgetPence: null }), catalogue).results.map((r) => r.item.id)
    expect(unfiltered).toContain('kent')
    expect(
      discover(query({ origin: null, budgetPence: null, place: 'cornwall' }), catalogue).results.map((r) => r.item.id)
    ).toEqual(['bodelva-only'])
  })

  it('filters free, family and adults-only experiences', () => {
    expect(ids({ free: true })).toEqual(['free', 'status-free'])
    expect(ids({ family: true })).toEqual(['kids', 'tagged'])
    expect(ids({ adultsOnly: true })).toEqual(['grown'])
  })

  it('offers only chips that have results', () => {
    const keys = quickFilterChips([items[0]], {}, { now: new Date('2026-12-28T00:00:00Z') }).map((c) => c.key)
    expect(keys).not.toContain('free')
    expect(keys).not.toContain('family')
    expect(keys).not.toContain('adults_only')
    const month = quickFilterChips(items, {}, { now: new Date('2026-12-28T00:00:00Z') }).find((c) => c.key === 'when')
    expect(month?.href).toBe('/discover?when=2026-12')
  })

  it('counts places and builds removable filters', () => {
    const places = listPlaceOptions(items)
    expect(places[0]).toEqual({ slug: 'cornwall', label: 'Cornwall', count: 2 })
    expect(places.map((place) => place.slug)).not.toContain('newquay')
    expect(places.map((place) => place.slug)).not.toContain('bodelva')
    expect(places.map((place) => place.slug)).not.toContain('kent')
    const sp = { place: 'cornwall', free: '1', from: 'SO50 5AA' }
    const pills = activeFilters(sp, places)
    expect(pills.map((p) => p.label)).toEqual(['Cornwall', 'Free', 'From SO50 5AA'])
    expect(pills[0].href).toBe('/discover?from=SO50+5AA&free=1')
    expect(discoverHref({}, { family: '1' })).toBe('/discover?family=1')
    expect(activeFilters({ stay: 'any', when: 'any' }, places)).toEqual([])
    expect(activeFilters({ category: 'day_out', place: 'cornwall' }, places)).toHaveLength(2)
    expect(activeFilters({ place: 'bodelva' }, places).map((pill) => pill.label)).toEqual(['bodelva'])
  })

  it('finds related experiences, boards and guides for a place', () => {
    expect(relatedExperiences(items[0], items)[0].id).toBe('kids')
    const board = (public_slug: string, primary_city: string | null) => ({
      id: public_slug, name: public_slug, public_description: null, cover_image_url: null,
      published_at: '', public_slug, author_name: 'FIBI', place_count: 1, directory_featured: false, primary_city,
    })
    expect(relatedBoards(items[0], [board('cornwall-escapes', 'Marazion'), board('blank', null)]).map((b) => b.id)).toEqual(['cornwall-escapes'])
    const guide = (slug: string, destination_name: string) => ({
      id: slug, title: slug, slug, excerpt: null, destination_name, city: null, country: 'United Kingdom',
      cover_image_url: null, featured: false, published_at: null, updated_at: '',
    })
    expect(relatedGuides(make('w', { where: 'Wales' }), [guide('nw', 'North Wales'), guide('c', 'Cornwall')]).map((g) => g.slug)).toEqual(['nw'])
  })
})
