import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const state = vi.hoisted(() => ({
  rows: [] as Array<{ user_id: string | null; invited_email: string | null }>,
  sent: [] as string[],
}))

vi.mock('@/lib/auth', () => ({
  requireUser: async () => ({
    user: { id: 'owner', email: 'owner@example.com' },
    supabase: {
      from: (table: string) => {
        const query = {
          select: () => query,
          eq: () =>
            table === 'itinerary_collaborators' ? Promise.resolve({ data: state.rows, error: null }) : query,
          single: async () => ({ data: { id: 'plan', user_id: 'owner', name: 'Wales' }, error: null }),
          maybeSingle: async () => ({ data: null, error: null }),
          insert: async (row: { invited_email: string }) => {
            state.rows.push({ user_id: null, invited_email: row.invited_email })
            return { error: null }
          },
        }
        return query
      },
    },
  }),
}))

vi.mock('@/lib/admin', () => ({
  getAdminSupabase: () => ({
    auth: { admin: { getUserById: async () => ({ data: { user: { email: 'joined@example.com' } } }) } },
  }),
}))
vi.mock('@/lib/itinerary-share-link', () => ({ ensureShareLink: async () => ({ token: 't' }) }))
vi.mock('@/lib/email-templates', () => ({
  sendInviteEmail: async ({ to }: { to: string }) => {
    state.sent.push(to)
  },
}))

import { POST } from '@/app/api/itinerary/invite/route'

const invite = (recipientEmail: string) =>
  POST(
    new NextRequest('http://localhost/api/itinerary/invite', {
      method: 'POST',
      body: JSON.stringify({ itinerary_id: 'plan', recipientEmail, share_type: 'collaborate' }),
    })
  )

describe('/api/itinerary/invite', () => {
  beforeEach(() => {
    state.rows = [
      { user_id: null, invited_email: 'friend@example.com' },
      { user_id: 'u2', invited_email: null },
    ]
    state.sent = []
  })

  it.each(['Owner@example.com', ' friend@example.com ', 'joined@example.com'])('does not email %s again', async (email) => {
    const res = await invite(email)
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ error: 'Already invited' })
    expect(state.sent).toEqual([])
  })

  it('rejects invalid emails and invites new people', async () => {
    expect((await invite('nope@')).status).toBe(400)
    expect((await invite('New@Example.com')).status).toBe(200)
    expect(state.sent).toEqual(['new@example.com'])
  })
})
