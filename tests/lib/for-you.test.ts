import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { CATALOGUE } from '@/lib/discover/catalogue'
import type { ApprovedDirectoryBoard } from '@/types/database'

vi.mock('@/lib/experiences/repository', () => ({
  listPublishedCatalogueItems: async () => CATALOGUE,
}))
vi.mock('@/lib/travel-guides', () => ({
  listPublishedGuides: async () => [],
}))

import { buildForYouFeed } from '@/lib/discover/for-you'

type Row = Record<string, unknown>

function fakeSupabase(tables: Record<string, Row[]>, options: { noTasteColumn?: boolean } = {}) {
  const selected: string[] = []
  const client = {
    from(table: string) {
      let rows = [...(tables[table] ?? [])]
      let columns = ''
      const result = () => {
        if (options.noTasteColumn && columns.includes('taste_preferences')) {
          return { data: null, error: { code: '42703', message: 'column profiles.taste_preferences does not exist' } }
        }
        return { data: rows, error: null }
      }
      const query = {
        select(cols: string) {
          columns = cols
          selected.push(cols)
          return query
        },
        eq(col: string, value: unknown) {
          rows = rows.filter((r) => r[col] === value)
          return query
        },
        order: () => query,
        limit: () => query,
        range: () => query,
        maybeSingle: async () => {
          const r = result()
          return { data: r.data?.[0] ?? null, error: r.error }
        },
        then(resolve: (v: unknown) => unknown) {
          return Promise.resolve(result()).then(resolve)
        },
      }
      return query
    },
  }
  return { client: client as unknown as SupabaseClient, selected }
}

const board = (slug: string, name: string): ApprovedDirectoryBoard => ({
  id: slug,
  name,
  public_description: null,
  cover_image_url: null,
  published_at: '2026-01-01',
  public_slug: slug,
  author_name: 'FIBI',
  place_count: 3,
  directory_featured: true,
  primary_city: null,
})

const boards = [board('hampshire-adventures', 'Hampshire adventures'), board('cornwall-escapes', 'Cornwall escapes')]
const NOW = new Date('2026-12-28T12:00:00Z')

describe('buildForYouFeed', () => {
  let tables: Record<string, Row[]>
  beforeEach(() => {
    tables = {
      saved_items: [],
      itineraries: [],
      travel_profiles: [],
      profiles: [{ id: 'u1', taste_preferences: { chips: [] }, signup_guide_id: null }],
    }
  })

  it('stays cold start for an account with only example saves', async () => {
    tables.saved_items = [{ user_id: 'u1', title: 'The Eden Project', location_city: 'Cornwall', is_example: true }]
    tables.itineraries = [{ id: 't', user_id: 'u1', name: 'Cornwall', is_example: true }]
    const feed = await buildForYouFeed(fakeSupabase(tables).client, 'u1', boards, NOW)
    expect(feed.personalised).toBe(false)
    expect(feed.picks).toEqual([])
    expect(feed.boards.map((b) => b.item.public_slug)).toEqual(boards.map((b) => b.public_slug))
    expect(feed.tasteAvailable).toBe(true)
  })

  it('personalises from real saves and never reads notes', async () => {
    tables.saved_items = [
      { user_id: 'u1', title: 'Mousehole', location_city: 'Cornwall', category: 'Beach', url: 'https://x.example', is_example: false },
    ]
    const { client, selected } = fakeSupabase(tables)
    const feed = await buildForYouFeed(client, 'u1', boards, NOW)
    expect(feed.personalised).toBe(true)
    expect(feed.boards[0].item.public_slug).toBe('cornwall-escapes')
    expect(feed.picks[0].item.where).toBe('Cornwall')
    expect(selected.join(',')).not.toMatch(/\bnotes\b/)
  })

  it('personalises from saved chips alone', async () => {
    tables.profiles[0].taste_preferences = { chips: ['coast_nature'] }
    const feed = await buildForYouFeed(fakeSupabase(tables).client, 'u1', boards, NOW)
    expect(feed.personalised).toBe(true)
    expect(feed.chips).toEqual(['coast_nature'])
    expect(feed.picks[0].reasonKind).toBe('taste')
  })

  it('works before the taste preferences migration', async () => {
    const feed = await buildForYouFeed(fakeSupabase(tables, { noTasteColumn: true }).client, 'u1', boards, NOW)
    expect(feed.tasteAvailable).toBe(false)
    expect(feed.chips).toEqual([])
    expect(feed.personalised).toBe(false)
  })
})
