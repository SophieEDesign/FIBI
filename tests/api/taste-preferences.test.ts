import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const state = vi.hoisted(() => ({
  anonymous: false,
  stored: { chips: [] as string[] },
  missing: false,
  written: null as Record<string, unknown> | null,
}))

vi.mock('@/lib/auth', () => ({
  requireUser: async () => {
    const query = {
      select: () => query,
      eq: () => query,
      update: (row: Record<string, unknown>) => {
        state.written = row
        state.stored = row.taste_preferences as { chips: string[] }
        return query
      },
      maybeSingle: async () =>
        state.missing
          ? { data: null, error: { code: '42703', message: 'column does not exist' } }
          : { data: { taste_preferences: state.stored }, error: null },
    }
    return {
      user: { id: 'u1', is_anonymous: state.anonymous },
      userId: 'u1',
      supabase: { from: () => query },
    }
  },
}))

import { GET, PUT } from '@/app/api/taste-preferences/route'

const put = (body: unknown) =>
  PUT(new Request('http://localhost/api/taste-preferences', { method: 'PUT', body: JSON.stringify(body) }) as NextRequest)
const get = () => GET(new Request('http://localhost/api/taste-preferences') as NextRequest)

describe('/api/taste-preferences', () => {
  beforeEach(() => {
    state.anonymous = false
    state.stored = { chips: [] }
    state.missing = false
    state.written = null
  })

  it('saves deduplicated chips and reads them back', async () => {
    const res = await put({ chips: ['relaxing', 'relaxing', 'day_out'] })
    expect(res.status).toBe(200)
    expect(state.written?.taste_preferences).toEqual({ chips: ['relaxing', 'day_out'] })
    expect(await (await get()).json()).toEqual({ chips: ['relaxing', 'day_out'] })
  })

  it('rejects unknown chips and anonymous users', async () => {
    expect((await put({ chips: ['nope'] })).status).toBe(400)
    state.anonymous = true
    expect((await put({ chips: ['day_out'] })).status).toBe(403)
    expect((await get()).status).toBe(403)
    expect(state.written).toBeNull()
  })

  it('reports when the column is not there yet', async () => {
    state.missing = true
    expect((await put({ chips: ['day_out'] })).status).toBe(503)
  })
})
