import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase } from '../mocks/fake-supabase'

let db: ReturnType<typeof createFakeSupabase>
vi.mock('@/lib/admin', () => ({ getAdminSupabase: () => db.client }))

import { loadDeliverySyncHealth, refreshEmailStatuses, syncEmailStatuses } from '@/lib/email-status-sync'
import { GET as cron } from '@/app/api/cron/email-status/route'

const USER = '11111111-1111-4111-8111-111111111111'
const SENT = new Date(Date.now() - 60_000).toISOString()
const fetchMock = vi.fn()

function log(id: string, extra: Record<string, unknown> = {}) {
  db.table('email_logs').push({
    id, user_id: null, recipient_email: `${id}@x.co`, campaign_id: 'c1',
    resend_email_id: `r-${id}`, status: 'sent', sent_at: SENT, ...extra,
  })
}

function resend(events: Record<string, string>) {
  fetchMock.mockImplementation(async () =>
    Response.json({
      has_more: false,
      data: Object.entries(events).map(([id, last_event]) => ({
        id: `r-${id}`, last_event, created_at: SENT, to: [`${id}@x.co`],
      })),
    })
  )
}

const row = (id: string) => db.table('email_logs').find((r) => r.id === id)!
const campaign = () => db.table('email_campaigns')[0]

beforeEach(() => {
  db = createFakeSupabase(
    {
      profiles: [{ id: USER, marketing_opt_in: true }],
      mailing_list_subscribers: [{ id: 's1', email: 'b@x.co', status: 'subscribed' }],
      email_opt_outs: [],
      email_logs: [],
      email_link_clicks: [],
      email_campaigns: [{ id: 'c1', opened_count: 0, clicked_count: 0, bounced_count: 0, complained_count: 0, unsubscribed_count: 0 }],
    },
    [{ id: USER, email: 's@x.co' }]
  )
  vi.stubEnv('RESEND_API_KEY', 're_test')
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('email status sync', () => {
  it('records each status once and updates campaign totals', async () => {
    log('d'); log('o'); log('k'); log('b'); log('s', { user_id: USER }); log('q')
    resend({ d: 'delivered', o: 'opened', k: 'clicked', b: 'bounced', s: 'complained', q: 'queued' })

    expect(await syncEmailStatuses()).toEqual({ checked: 6, updated: 5, campaigns: 1 })
    expect(row('d').delivered_at).toBe(SENT)
    expect(row('d').opened_at).toBeUndefined()
    expect(row('o').opened_at).toBe(SENT)
    expect(row('k').opened_at).toBe(SENT)
    expect(row('b').bounced_at).toBe(SENT)
    expect(row('s').complained_at).toBe(SENT)
    expect(row('q').delivered_at).toBeUndefined()
    expect(campaign()).toMatchObject({ opened_count: 2, clicked_count: 1, bounced_count: 1, complained_count: 1 })
    expect(db.table('mailing_list_subscribers')[0].status).toBe('unsubscribed')
    expect(db.table('profiles')[0].marketing_opt_in).toBe(false)

    expect(await syncEmailStatuses()).toEqual({ checked: 6, updated: 0, campaigns: 0 })
    expect(db.table('email_link_clicks')).toHaveLength(1)
  })

  it('keeps an earlier open time', async () => {
    log('o', { opened_at: '2020-01-01T00:00:00Z' })
    resend({ o: 'clicked' })
    await syncEmailStatuses()
    expect(row('o').opened_at).toBe('2020-01-01T00:00:00Z')
  })

  it('ignores sends older than 30 days', async () => {
    log('old', { sent_at: new Date(Date.now() - 31 * 86_400_000).toISOString() })
    expect((await syncEmailStatuses()).checked).toBe(0)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('follows Resend pages', async () => {
    log('a'); log('z')
    fetchMock
      .mockResolvedValueOnce(Response.json({ has_more: true, data: [{ id: 'r-a', last_event: 'opened' }] }))
      .mockResolvedValueOnce(Response.json({ has_more: false, data: [{ id: 'r-z', last_event: 'opened' }] }))
    expect((await syncEmailStatuses()).updated).toBe(2)
    expect(String(fetchMock.mock.calls[1][0])).toContain('after=r-a')
  })

  it('protects the cron and reports Resend failures', async () => {
    vi.stubEnv('CRON_SECRET', 'a-long-enough-secret')
    const url = 'https://www.fibi.world/api/cron/email-status'
    expect((await cron(new NextRequest(url))).status).toBe(401)

    log('a')
    fetchMock.mockResolvedValue(new Response('', { status: 401 }))
    const res = await cron(new NextRequest(url, { headers: { authorization: 'Bearer a-long-enough-secret' } }))
    expect(res.status).toBe(500)
  })

  it('swallows failures and throttles admin refreshes', async () => {
    log('a')
    fetchMock.mockImplementation(async () => new Response('', { status: 500 }))
    await expect(refreshEmailStatuses()).resolves.toBeUndefined()
    await refreshEmailStatuses()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('delivery sync health', () => {
  const setting = (key: string) => db.table('site_settings').find((r) => r.key === key)?.value

  it('records failures and clears them after a success', async () => {
    log('a')
    fetchMock.mockImplementation(async () => new Response('', { status: 401 }))
    await expect(syncEmailStatuses()).rejects.toThrow()
    expect(setting('email_status_sync_last_error')).toBe('Resend returned 401')
    expect((await loadDeliverySyncHealth()).ok).toBe(false)

    resend({ a: 'delivered' })
    await syncEmailStatuses()
    expect(setting('email_status_sync_last_error')).toBe('')
    expect(setting('email_status_sync_last_ok_at')).toBeTruthy()
    expect((await loadDeliverySyncHealth()).ok).toBe(true)
  })

  it('warns about a missing key or a stale sync only when emails went out', async () => {
    vi.stubEnv('RESEND_API_KEY', '')
    expect((await loadDeliverySyncHealth()).ok).toBe(false)
    vi.stubEnv('RESEND_API_KEY', 're_test')
    vi.stubEnv('RESEND_WEBHOOK_SECRET', '')
    expect((await loadDeliverySyncHealth()).ok).toBe(true)
    log('a')
    expect((await loadDeliverySyncHealth()).ok).toBe(false)
  })
})
