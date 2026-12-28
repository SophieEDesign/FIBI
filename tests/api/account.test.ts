import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const state = vi.hoisted(() => ({
  userId: 'u1',
  signedIn: true,
  anonymous: false,
  filters: [] as Array<[string, string, unknown]>,
  deleted: [] as string[],
  removed: [] as string[],
}))

const tables: Record<string, Array<Record<string, unknown>>> = {
  saved_items: [],
  itineraries: [],
}

vi.mock('@/lib/auth', async () => {
  const { NextResponse } = await import('next/server')
  return {
    requireUser: async () =>
      state.signedIn
        ? {
            user: { id: state.userId, email: 'sam@example.com', is_anonymous: state.anonymous },
            userId: state.userId,
            supabase: {
              from: (table: string) => {
                const query = {
                  select: () => query,
                  eq: (column: string, value: unknown) => {
                    state.filters.push([table, column, value])
                    return query
                  },
                  order: () => query,
                  // Return everything visible, as RLS would for shared plans.
                  range: async () => ({ data: tables[table], error: null }),
                }
                return query
              },
            },
          }
        : NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
  }
})

vi.mock('@/lib/admin', () => ({
  getAdminSupabase: () => ({
    from: () => ({ update: () => ({ eq: async () => ({ error: null }) }) }),
    auth: {
      admin: {
        deleteUser: async (id: string) => {
          state.deleted.push(id)
          return { error: null }
        },
      },
    },
    storage: {
      from: () => ({
        list: async (path: string) => {
          if (path === state.userId) return { data: [{ name: 'a.jpg', id: '1' }, { name: 'thumbs', id: null }], error: null }
          if (path === `${state.userId}/thumbs`) return { data: [{ name: 'b.jpg', id: '2' }], error: null }
          return { data: [], error: null }
        },
        remove: async (paths: string[]) => {
          state.removed.push(...paths)
          return { error: null }
        },
      }),
    },
  }),
}))

import { GET } from '@/app/api/account/export/route'
import { POST } from '@/app/api/account/delete/route'

const exportRequest = (format: string, headers: Record<string, string> = {}) =>
  GET(new NextRequest(`http://localhost/api/account/export?format=${format}`, { headers }))
const deleteRequest = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new NextRequest('http://localhost/api/account/delete', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { cookie: 'sb-test-auth-token=abc', ...headers },
    })
  )

let counter = 0
beforeEach(() => {
  state.userId = `user-${++counter}`
  state.signedIn = true
  state.anonymous = false
  state.filters = []
  state.deleted = []
  state.removed = []
  tables.saved_items = [
    { id: 's1', user_id: state.userId, title: 'Mine', notes: 'My note', itinerary_id: 'p1', created_at: '2026-01-01' },
    { id: 's2', user_id: 'someone-else', title: 'Theirs', notes: 'Secret' },
  ]
  tables.itineraries = [
    { id: 'p1', user_id: state.userId, name: 'Wales', start_date: null, end_date: null },
    { id: 'p2', user_id: state.userId, name: 'Empty plan', start_date: null, end_date: null },
    { id: 'p3', user_id: 'someone-else', name: 'Their plan' },
  ]
})

describe('/api/account/export', () => {
  it('exports only the signed-in user data, with their notes', async () => {
    const res = await exportRequest('json')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.saved_places.map((p: { title: string; notes: string }) => [p.title, p.notes])).toEqual([['Mine', 'My note']])
    expect(body.plans.map((p: { name: string }) => p.name)).toEqual(['Wales', 'Empty plan'])
    expect(state.filters).toEqual([
      ['saved_items', 'user_id', state.userId],
      ['itineraries', 'user_id', state.userId],
    ])
  })

  it('exports CSV including empty plans', async () => {
    const text = await (await exportRequest('csv')).text()
    expect(text).toContain('My note')
    expect(text).toContain('Empty plan')
    expect(text).not.toContain('Secret')
  })

  it('rejects signed-out, cross-site and repeated requests', async () => {
    expect((await exportRequest('xml')).status).toBe(400)
    expect((await exportRequest('json', { 'sec-fetch-site': 'cross-site' })).status).toBe(403)
    for (let i = 0; i < 10; i++) await exportRequest('json')
    expect((await exportRequest('json')).status).toBe(429)
    state.signedIn = false
    expect((await exportRequest('json')).status).toBe(401)
  })
})

describe('/api/account/delete', () => {
  it('deletes only the signed-in user and their files', async () => {
    const res = await deleteRequest({ confirmation: 'DELETE', user_id: 'someone-else', id: 'someone-else' })
    expect(res.status).toBe(200)
    expect(state.deleted).toEqual([state.userId])
    expect(state.removed).toEqual([`${state.userId}/a.jpg`, `${state.userId}/thumbs/b.jpg`])
    expect(res.headers.get('set-cookie')).toContain('sb-test-auth-token=;')
  })

  it('accepts the account email as confirmation', async () => {
    expect((await deleteRequest({ confirmation: ' SAM@example.com' })).status).toBe(200)
  })

  it('refuses without valid confirmation', async () => {
    expect((await deleteRequest({ confirmation: 'delete me' })).status).toBe(400)
    expect((await deleteRequest({ confirmation: 'DELETE' }, { origin: 'https://evil.test' })).status).toBe(403)
    state.anonymous = true
    expect((await deleteRequest({ confirmation: 'DELETE' })).status).toBe(403)
    expect(state.deleted).toEqual([])
  })
})
