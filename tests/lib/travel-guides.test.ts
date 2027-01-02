import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>
const state = vi.hoisted(() => ({ guides: [] as Record<string, unknown>[], selects: [] as string[], filters: [] as unknown[] }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (table: string) => {
      const rows = () => (table === 'travel_guides' ? state.guides : [])
      const query = {
        select: (columns: string) => (state.selects.push(columns), query),
        eq: (column: string, value: unknown) => (state.filters.push([column, value]), query),
        order: () => query,
        limit: () => query,
        maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
        then: (resolve: (v: unknown) => unknown) => resolve({ data: rows(), error: null }),
      }
      return query
    },
  }),
}))

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
    createElement('a', { href, ...rest }, children as never),
}))
vi.mock('@/components/guides/TravelGuideView', () => ({ default: () => null }))
vi.mock('@/components/guides/GuideViewBeacon', () => ({ default: () => null }))

import GuidesHub from '@/components/guides/GuidesHub'
import { generateMetadata } from '@/app/travel-guides/[slug]/page'
import {
  guideDestinationChips,
  guideMetaTitle,
  listPublishedGuides,
  parseGuidePlaceDescription,
  saveAllLabel,
  sharedGuideSources,
  socialGuidePlatform,
  type GuideCard,
} from '@/lib/travel-guides'
import { boardForGuide } from '@/lib/travel-guides-shared'

function guide(overrides: Partial<GuideCard> = {}): GuideCard {
  return {
    id: 'g1',
    title: 'Mallorca gems',
    slug: 'mallorca',
    excerpt: 'Quiet coves.',
    destination_name: 'Mallorca',
    city: null,
    country: 'Spain',
    cover_image_url: 'https://example.com/a.jpg',
    featured: true,
    published_at: '2026-12-01',
    updated_at: '2026-12-01',
    ...overrides,
  } as GuideCard
}

const wales = guide({ id: 'g2', title: 'Wales gems', slug: 'wales', destination_name: 'North Wales', country: 'United Kingdom' })

beforeEach(() => {
  state.guides = []
  state.selects = []
  state.filters = []
})

describe('guide metadata title', () => {
  it('leaves the brand suffix to the layout template', () => {
    expect(guideMetaTitle({ title: 'A', seo_title: 'Mallorca gems | FIBI' })).toBe('Mallorca gems')
    expect(guideMetaTitle({ title: 'A', seo_title: 'B – FIBI | FIBI' })).toBe('B')
    expect(guideMetaTitle({ title: 'Wales', seo_title: null })).toBe('Wales')
    expect(guideMetaTitle({ title: 'Wales', seo_title: 'Best of FIBI picks' })).toBe('Best of FIBI picks')
  })

  it('is used by the detail page', async () => {
    state.guides = [{ ...guide(), seo_title: 'Mallorca gems | FIBI' }]
    const meta = await generateMetadata({ params: Promise.resolve({ slug: 'mallorca' }) })
    expect(meta.title).toBe('Mallorca gems')
    state.guides = []
    expect((await generateMetadata({ params: Promise.resolve({ slug: 'x' }) })).title).toBe('Travel Guide')
  })
})

describe('guide boards', () => {
  it('pairs the North Wales guide with the North Wales board', () => {
    expect(boardForGuide('north-wales-hidden-gems')).toEqual({
      slug: 'north-wales-escapes',
      name: 'North Wales escapes',
    })
    expect(boardForGuide('mallorca-hidden-gems')).toBeNull()
  })
})

describe('destination chips', () => {
  it('opens a lone guide directly, inside the given base path', () => {
    expect(guideDestinationChips([guide(), wales])).toEqual([
      { slug: 'spain', label: 'Mallorca', href: '/travel-guides/mallorca', count: 1 },
      { slug: 'united-kingdom', label: 'North Wales', href: '/travel-guides/wales', count: 1 },
    ])
    expect(guideDestinationChips([guide()], '/app/guides')[0].href).toBe('/app/guides/mallorca')
  })

  it('opens the destination hub for two or more guides', () => {
    const second = guide({ id: 'g3', slug: 'menorca', destination_name: 'Menorca' })
    expect(guideDestinationChips([guide(), second], '/app/guides')).toEqual([
      { slug: 'spain', label: 'Spain', href: '/travel-guides/in/spain', count: 2 },
    ])
  })

  it('skips guides without a destination', () => {
    expect(guideDestinationChips([guide({ country: null, destination_name: null })])).toEqual([])
  })
})

describe('listPublishedGuides', () => {
  it('adds place counts from one published-only query', async () => {
    state.guides = [{ ...guide(), travel_guide_places: [{ count: 8 }] } as Row]
    const [card] = await listPublishedGuides()
    expect(card.place_count).toBe(8)
    expect(card).not.toHaveProperty('travel_guide_places')
    expect(state.selects).toHaveLength(1)
    expect(state.selects[0]).toContain('travel_guide_places(count)')
    expect(state.filters).toContainEqual(['status', 'published'])
  })
})

describe('place content', () => {
  const link = (source_url: string, source_platform = 'Web') => ({ source_url, source_platform, video_url: null })

  it('pulls out tips, categories and tags', () => {
    const parsed = parseGuidePlaceDescription(
      'A quiet village.\n\nFIBI tip: Go early.\nFIBI category: Village\nGood for: Walks · Views'
    )
    expect(parsed).toEqual({
      body: 'A quiet village.',
      category: 'Village',
      goodFor: ['Walks', 'Views'],
      tip: { label: 'FIBI tip', text: 'Go early.' },
    })
  })

  it('does not split a sentence that happens to mention a FIBI save', () => {
    const parsed = parseGuidePlaceDescription(
      'This might be my favourite kind of place to save: somewhere you see once in a Reel and immediately want to find.\n\nGood for: sunset · wine'
    )
    expect(parsed.body).toContain('somewhere you see once in a Reel')
    expect(parsed.tip).toBeNull()
  })

  it('finds repeated non-social sources', () => {
    const shared = 'https://www.illesbalears.travel/en/mallorca/'
    const social = 'https://www.tiktok.com/@a/video/1'
    expect(
      sharedGuideSources([link(shared), link(shared), link('https://a.com/x'), link(social, 'TikTok'), link(social, 'TikTok')])
    ).toEqual([{ url: shared, label: 'illesbalears.travel' }])
  })

  it('labels platforms and saving consistently', () => {
    expect(socialGuidePlatform('Web')).toBeNull()
    expect(socialGuidePlatform('instagram')).toBe('Instagram')
    expect(saveAllLabel(8)).toBe('Save all 8 places')
    expect(saveAllLabel(1)).toBe('Save this place')
  })
})

describe('guides hub', () => {
  it('shows excerpt, counts and app links', () => {
    const html = renderToStaticMarkup(
      createElement(GuidesHub, { guides: [guide({ place_count: 8 }), wales], basePath: '/app/guides' })
    )
    expect(html).toContain('Quiet coves.')
    expect(html).toContain('8 places')
    expect(html).toContain('href="/app/guides/wales"')
    expect(html).not.toContain('/travel-guides')
  })

  it('omits the more-guides heading and offers a way on when empty', () => {
    const one = renderToStaticMarkup(createElement(GuidesHub, { guides: [guide()] }))
    expect(one).not.toMatch(/Latest|More guides/)
    const empty = renderToStaticMarkup(createElement(GuidesHub, { guides: [] }))
    expect(empty).toContain('href="/discover"')
    expect(empty).toContain('href="/collections"')
  })
})
