import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ForYouFeed } from '@/lib/discover/for-you'
import type { CatalogueItem } from '@/lib/discover/types'
import type { ApprovedDirectoryBoard } from '@/types/database'

const state = vi.hoisted(() => ({
  user: null as { id: string } | null,
  boards: [] as unknown[],
  feed: null as unknown,
  feedCalls: 0,
}))

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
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

function feed(personalised: boolean): ForYouFeed {
  return { personalised, items: [place], reason: 'Because of your saves.' }
}

async function render() {
  return renderToStaticMarkup(await CollectionsPage())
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
    const html = await render()
    expect(html.indexOf('/board/board-2')).toBeLessThan(html.indexOf('Chosen for you'))
    expect(html).not.toContain('More boards')
  })

  it('shows the empty state and the shortlist when there are no boards', async () => {
    state.boards = []
    const html = await render()
    expect(html).toContain('No collections here yet.')
    expect(html).toContain('Coastal walk')
  })
})
