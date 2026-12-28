import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ForYouFeed } from '@/lib/discover/for-you'
import type { CatalogueItem } from '@/lib/discover/types'
import type { ApprovedDirectoryBoard } from '@/types/database'

const state = vi.hoisted(() => ({
  user: null as { id: string; is_anonymous?: boolean } | null,
  boards: [] as unknown[],
  feed: null as unknown,
  feedCalls: 0,
}))

vi.mock('next/link', () => ({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  default: ({ href, children, scroll, ...rest }: { href: string; children: unknown; scroll?: boolean }) =>
    createElement('a', { href, ...rest }, children as never),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
  }),
}))

vi.mock('@/lib/experiences/repository', () => ({
  listApprovedDirectoryBoards: async () => state.boards,
}))

vi.mock('@/lib/discover/for-you', () => ({
  buildForYouFeed: async () => {
    state.feedCalls += 1
    return state.feed
  },
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {} }),
}))

vi.mock('@/components/SaveExperienceButton', () => ({
  default: ({ label }: { label: string }) => createElement('button', null, label),
}))

import CollectionsPage from '@/app/collections/page'

function boards(count: number): ApprovedDirectoryBoard[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `b${i}`,
    name: `Board ${i}`,
    public_description: null,
    cover_image_url: null,
    published_at: '2026-12-01',
    public_slug: `board-${i}`,
    author_name: 'FIBI',
    place_count: 3,
    directory_featured: false,
    primary_city: null,
  }))
}

const place = {
  id: 'p1',
  title: 'Coastal walk',
  where: 'Dorset',
  category: 'day_out',
} as CatalogueItem

function feed(personalised: boolean, overrides: Partial<ForYouFeed> = {}): ForYouFeed {
  return {
    personalised,
    items: personalised ? [place] : [],
    picks: personalised ? [{ item: place, reason: 'More days out', reasonKind: 'category' }] : [],
    reason: 'Because of your saves.',
    boards: (state.boards as ApprovedDirectoryBoard[]).map((item) => ({ item, score: 0, reason: null, reasonKind: null })),
    guides: [],
    chips: [],
    tasteAvailable: true,
    hasHome: false,
    ...overrides,
  }
}

async function render() {
  return renderToStaticMarkup(await CollectionsPage({ searchParams: Promise.resolve({}) }))
}

describe('collections page', () => {
  beforeEach(() => {
    state.user = { id: 'u1' }
    state.boards = boards(8)
    state.feed = feed(true)
    state.feedCalls = 0
  })

  it('shows only boards to signed-out visitors', async () => {
    state.user = null
    const html = await render()
    expect(state.feedCalls).toBe(0)
    expect(html).not.toContain('Chosen for you')
    expect(html).not.toContain('More boards')
    expect(html).toContain('/board/board-7')
    expect(html).not.toContain('Tune your For you')
  })

  it('treats anonymous sessions as signed out', async () => {
    state.user = { id: 'u1', is_anonymous: true }
    const html = await render()
    expect(state.feedCalls).toBe(0)
    expect(html).not.toContain('Tune your For you')
    expect(html).toContain('Sign in to see picks shaped around you.')
  })

  it('opens the taste chips for cold-start users', async () => {
    state.feed = feed(false)
    const html = await render()
    expect(html).toContain('Pick a few things you love')
    expect(html).toContain('aria-pressed="false"')
    expect(html.indexOf('Tune your For you')).toBeLessThan(html.indexOf('Ready-made boards</h2>'))
  })

  it('collapses saved picks and hides chips before the migration', async () => {
    state.feed = feed(true, { chips: ['coast_nature'], hasHome: true })
    const html = await render()
    expect(html).toContain('Your picks:')
    expect(html).not.toContain('Set your home')
    state.feed = feed(true, { tasteAvailable: false })
    expect(await render()).not.toContain('Tune your For you')
  })

  it('shows reasons and follows the personalised board order', async () => {
    const list = boards(8)
    state.boards = list
    state.feed = feed(true, {
      boards: [
        { item: list[7], score: 10, reason: 'Because you saved places in Cornwall', reasonKind: 'saved_place' },
        ...list.slice(0, 7).map((item) => ({ item, score: 0, reason: null, reasonKind: null })),
      ],
    })
    const html = await render()
    expect(html.indexOf('/board/board-7')).toBeLessThan(html.indexOf('/board/board-0'))
    expect(html).toContain('Because you saved places in Cornwall')
    expect(html).toContain('More days out')
    expect(html).toContain('<button>Save</button>')
  })

  it('hides the shortlist when it is not personalised', async () => {
    state.feed = feed(false)
    const html = await render()
    expect(html).not.toContain('Coastal walk')
    expect(html).toContain('Save a few places')
  })

  it('places the personalised shortlist after the first six boards', async () => {
    const html = await render()
    const shortlist = html.indexOf('Chosen for you')
    expect(html.indexOf('/board/board-5')).toBeLessThan(shortlist)
    expect(html.indexOf('/board/board-6')).toBeGreaterThan(shortlist)
    expect(html).toContain('More boards')
  })

  it('keeps the shortlist last when there are few boards', async () => {
    state.boards = boards(3)
    state.feed = feed(true)
    const html = await render()
    expect(html.indexOf('/board/board-2')).toBeLessThan(html.indexOf('Chosen for you'))
    expect(html).not.toContain('More boards')
  })

  it('shows the empty state and the shortlist when there are no boards', async () => {
    state.boards = []
    state.feed = feed(true)
    const html = await render()
    expect(html).toContain('No collections here yet.')
    expect(html).toContain('Coastal walk')
  })

  it('invites signed-out visitors to sign in before sharing', async () => {
    state.user = null
    const html = await render()
    expect(html).toContain('href="/login?redirect=%2Fapp%2Fcalendar"')
    expect(html).toContain('Sign in or join free to share one of your boards')
    expect(html).toContain('href="/signup?redirect=%2Fapp%2Fcalendar"')
    expect(html).not.toContain('href="/app/calendar"')
  })

  it('caps Featured and filters by region', async () => {
    state.boards = ['cornwall-escapes', 'hampshire-adventures', 'discover-the-dorset-coast'].map((public_slug, i) => ({
      ...boards(3)[i],
      public_slug,
      directory_featured: true,
    }))
    state.feed = feed(true)
    const html = await render()
    expect(html.match(/>Featured</g)).toHaveLength(2)
    expect(html).toContain('href="/collections?region=cornwall"')

    const filtered = renderToStaticMarkup(await CollectionsPage({ searchParams: Promise.resolve({ region: 'cornwall' }) }))
    expect(filtered).toContain('/board/cornwall-escapes')
    expect(filtered).not.toContain('/board/hampshire-adventures')
    expect(filtered).toMatch(/href="\/collections\?region=cornwall"[^>]*aria-current="page"/)
  })
})
