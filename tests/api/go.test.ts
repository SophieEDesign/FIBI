import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const LINK_ID = '11111111-1111-4111-8111-111111111111'
const EXPERIENCE_ID = '22222222-2222-4222-8222-222222222222'

type Row = Record<string, unknown>

const db: { tables: Record<string, Row[]>; inserts: Array<{ table: string; row: Row }> } = {
  tables: {},
  inserts: [],
}

function from(table: string) {
  const filters: Array<[string, unknown]> = []
  const query = {
    select: () => query,
    eq: (column: string, value: unknown) => {
      filters.push([column, value])
      return query
    },
    maybeSingle: async () => ({
      data: (db.tables[table] || []).find((row) => filters.every(([c, v]) => row[c] === v)) ?? null,
      error: null,
    }),
    insert: async (row: Row) => {
      db.inserts.push({ table, row })
      return { error: null }
    },
  }
  return query
}

vi.mock('@/lib/admin', () => ({ getAdminSupabase: () => ({ from }) }))

import { GET } from '@/app/api/go/[id]/route'

function go(id = LINK_ID) {
  return GET(new NextRequest(`https://www.fibi.world/api/go/${id}`), { params: Promise.resolve({ id }) })
}

describe('GET /api/go/[id]', () => {
  let link: Row

  beforeEach(() => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-key')
    link = {
      id: LINK_ID,
      experience_id: EXPERIENCE_ID,
      destination_url: 'https://partner.example.com/book?ref=original',
      tracking_param_template: '?ref=fibi&utm_source=fibi',
      is_active: true,
    }
    db.tables = {
      experience_affiliate_links: [link],
      experiences: [{ id: EXPERIENCE_ID, status: 'published' }],
    }
    db.inserts = []
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns 404 for a non-UUID', async () => {
    expect((await go('not-a-uuid')).status).toBe(404)
  })

  it('returns 404 without the service role key', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    expect((await go()).status).toBe(404)
  })

  it('returns 404 for an inactive link', async () => {
    link.is_active = false
    expect((await go()).status).toBe(404)
  })

  it('returns 404 for an unpublished experience', async () => {
    db.tables.experiences[0].status = 'draft'
    expect((await go()).status).toBe(404)
    expect(db.inserts).toHaveLength(0)
  })

  it('returns 400 for an unsafe destination', async () => {
    link.destination_url = 'http://127.0.0.1/admin'
    expect((await go()).status).toBe(400)
    expect(db.inserts).toHaveLength(0)
  })

  it('logs the click and redirects with tracking params', async () => {
    const res = await go()
    expect(res.status).toBe(307)
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    const target = new URL(res.headers.get('location')!)
    expect(target.searchParams.get('ref')).toBe('original')
    expect(target.searchParams.get('utm_source')).toBe('fibi')
    expect(db.inserts).toEqual([
      { table: 'affiliate_link_clicks', row: { affiliate_link_id: LINK_ID, experience_id: EXPERIENCE_ID } },
    ])
  })
})
