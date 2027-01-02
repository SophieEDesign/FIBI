import { describe, expect, it } from 'vitest'
import { shouldAutoOpenWelcome } from '@/lib/welcome-howto'

function client(saved: object, profile: object) {
  return {
    from: (table: string) => ({
      select: () => ({
        eq: () => (table === 'saved_items' ? Promise.resolve(saved) : { maybeSingle: async () => profile }),
      }),
    }),
  } as never
}

describe('shouldAutoOpenWelcome', () => {
  const fresh = { data: { welcome_howto_dismissed_at: null }, error: null }

  it('opens only for new accounts with nothing saved', async () => {
    expect(await shouldAutoOpenWelcome(client({ count: 0, error: null }, fresh), 'u1')).toBe(true)
  })

  it('stays closed for people who already have saved places', async () => {
    expect(await shouldAutoOpenWelcome(client({ count: 228, error: null }, fresh), 'u1')).toBe(false)
  })

  it('stays closed once dismissed on another device', async () => {
    const dismissed = { data: { welcome_howto_dismissed_at: '2026-12-01T00:00:00Z' }, error: null }
    expect(await shouldAutoOpenWelcome(client({ count: 0, error: null }, dismissed), 'u1')).toBe(false)
  })

  it('still works before the profile column exists', async () => {
    const missing = { data: null, error: { code: '42703', message: 'column does not exist' } }
    expect(await shouldAutoOpenWelcome(client({ count: 0, error: null }, missing), 'u1')).toBe(true)
  })

  it('stays closed if the check fails', async () => {
    expect(await shouldAutoOpenWelcome(client({ count: null, error: { message: 'nope' } }, fresh), 'u1')).toBe(false)
  })
})
