import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase } from '../mocks/fake-supabase'

let db: ReturnType<typeof createFakeSupabase>
const sendEmail = vi.fn()

vi.mock('@/lib/admin', () => ({
  getAdminSupabase: () => db.client,
  requireAdmin: async () => ({ userId: 'admin' }),
}))
vi.mock('@/lib/resend', () => ({ sendEmail: (args: unknown) => sendEmail(args) }))
vi.mock('svix', () => ({ Webhook: class { verify() {} } }))

import { POST as subscribe } from '@/app/api/mailing-list/route'
import { POST as confirm } from '@/app/api/mailing-list/confirm/route'
import { POST as webhook } from '@/app/api/webhooks/resend/route'
import { POST as sendWelcome } from '@/app/api/admin/send-welcome/route'
import { POST as sendNudge } from '@/app/api/admin/send-onboarding-nudge/route'
import { MISSING_FOOTER_MESSAGE } from '@/lib/email-footer-address'
import { unsubscribeFromMailingListByToken } from '@/lib/mailing-list'

const USER = '11111111-1111-4111-8111-111111111111'
const LIST = '22222222-2222-4222-8222-222222222222'
let ip = 0

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  ip += 1
  return new NextRequest(`https://www.fibi.world${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${ip}`, ...headers },
    body: JSON.stringify(body),
  })
}

const sub = () => db.table('mailing_list_subscribers')[0]

beforeEach(() => {
  db = createFakeSupabase(
    { profiles: [{ id: USER, marketing_opt_in: false }], mailing_list_subscribers: [], email_opt_outs: [], email_logs: [], site_settings: [{ key: 'email_footer_address', value: 'FIBI Ltd, 1 High St' }] },
    [{ id: USER, email: 'person@x.co' }]
  )
  db.rpcs.get_admin_user_overview_by_id = () => [
    { id: USER, email: 'person@x.co', email_confirmed_at: '2026-01-01', created_at: '2026-01-01', places_count: 0 },
  ]
  sendEmail.mockReset().mockResolvedValue({ id: 'r1' })
  vi.stubEnv('RESEND_WEBHOOK_SECRET', 'whsec_test')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('manual admin emails', () => {
  for (const [name, handler, slug] of [
    ['welcome', sendWelcome, 'welcome'],
    ['nudge', sendNudge, 'onboarding-nudge'],
  ] as const) {
    it(`refuses ${name} when not opted in`, async () => {
      const res = await handler(post('/x', { userId: USER }))
      expect(res.status).toBe(400)
      expect((await res.json()).error).toBe("This person hasn't opted in to product emails")
      expect(sendEmail).not.toHaveBeenCalled()
    })

    it(`refuses ${name} when suppressed`, async () => {
      db.table('profiles')[0].marketing_opt_in = true
      db.table('email_opt_outs').push({ email: 'person@x.co', source: 'complaint' })
      const res = await handler(post('/x', { userId: USER }))
      expect(res.status).toBe(400)
      expect(sendEmail).not.toHaveBeenCalled()
    })

    it(`refuses ${name} without a usable footer address`, async () => {
      db.table('profiles')[0].marketing_opt_in = true
      db.table('site_settings')[0].value = 'FIBI. United Kingdom'
      const res = await handler(post('/x', { userId: USER }))
      expect(res.status).toBe(400)
      expect((await res.json()).error).toBe(MISSING_FOOTER_MESSAGE)
      expect(sendEmail).not.toHaveBeenCalled()
    })

    it(`sends and logs ${name} for an opted-in person`, async () => {
      db.table('profiles')[0].marketing_opt_in = true
      const res = await handler(post('/x', { userId: USER }))
      expect(res.status).toBe(200)
      expect(sendEmail.mock.calls[0][0].userId).toBe(USER)
      expect(sendEmail.mock.calls[0][0].plainTextFromHtml).toBe(true)
      expect(db.table('email_logs')[0]).toMatchObject({
        user_id: USER, template_slug: slug, status: 'sent', resend_email_id: 'r1',
      })
    })
  }
})

describe('mailing-list double opt-in', () => {
  it('keeps new addresses pending until confirmed', async () => {
    const res = await subscribe(post('/api/mailing-list', { email: 'New@x.co' }))
    expect(res.status).toBe(200)
    expect(sub()).toMatchObject({ email: 'new@x.co', status: 'pending' })
    expect(sendEmail.mock.calls[0][0].transactional).toBe(true)

    const done = await confirm(post('/api/mailing-list/confirm', { token: sub().confirm_token }))
    expect(done.status).toBe(200)
    expect(sub().status).toBe('subscribed')
    expect(sub().confirm_token).toBeNull()
  })

  it('does not re-subscribe without confirmation', async () => {
    db.table('mailing_list_subscribers').push({ id: 's1', email: 'back@x.co', status: 'unsubscribed', unsubscribe_token: LIST })
    db.table('email_opt_outs').push({ email: 'back@x.co', source: 'unsubscribe' })
    await subscribe(post('/api/mailing-list', { email: 'back@x.co' }))
    expect(sub().status).toBe('pending')
    expect(db.table('email_opt_outs')).toHaveLength(1)

    await confirm(post('/api/mailing-list/confirm', { token: sub().confirm_token }))
    expect(sub().status).toBe('subscribed')
    expect(db.table('email_opt_outs')).toHaveLength(0)
  })

  for (const source of ['bounce', 'complaint']) {
    it(`never clears a ${source} suppression`, async () => {
      db.table('email_opt_outs').push({ email: 'bad@x.co', source })
      const res = await subscribe(post('/api/mailing-list', { email: 'bad@x.co' }))
      expect(res.status).toBe(200)
      expect(sendEmail).not.toHaveBeenCalled()
      expect(db.table('email_opt_outs')).toHaveLength(1)

      db.table('mailing_list_subscribers').push({
        id: 's2', email: 'bad@x.co', status: 'pending', confirm_token: LIST, confirm_sent_at: new Date().toISOString(),
      })
      const done = await confirm(post('/api/mailing-list/confirm', { token: LIST }))
      expect(done.status).toBe(400)
      expect(db.table('email_opt_outs')).toHaveLength(1)
    })
  }

  it('gives the same answer for existing subscribers', async () => {
    const fresh = await (await subscribe(post('/api/mailing-list', { email: 'a@x.co' }))).json()
    sub().status = 'subscribed'
    const again = await (await subscribe(post('/api/mailing-list', { email: 'a@x.co' }))).json()
    expect(again).toEqual(fresh)
  })

  it('fails safely before the migration', async () => {
    db.missingColumns.add('mailing_list_subscribers.confirm_token')
    const res = await subscribe(post('/api/mailing-list', { email: 'a@x.co' }))
    expect(res.status).toBe(500)
    expect(db.table('mailing_list_subscribers')).toHaveLength(0)
  })

  it('stamps guest logs on unsubscribe', async () => {
    db.table('mailing_list_subscribers').push({ id: 's1', email: 'g@x.co', status: 'subscribed', unsubscribe_token: LIST })
    db.table('email_logs').push({ id: 'l1', user_id: null, recipient_email: 'g@x.co', status: 'sent', sent_at: new Date().toISOString() })
    await unsubscribeFromMailingListByToken(LIST)
    expect(sub().status).toBe('unsubscribed')
    expect(db.table('email_logs')[0].unsubscribed_at).toBeTruthy()
  })
})

describe('Resend webhook', () => {
  for (const [type, source] of [['email.bounced', 'bounce'], ['email.complained', 'complaint']]) {
    it(`suppresses guest recipients on ${type}`, async () => {
      db.table('mailing_list_subscribers').push({ id: 's1', email: 'g@x.co', status: 'subscribed', unsubscribe_token: LIST })
      db.table('email_logs').push({
        id: 'l1', user_id: null, recipient_email: 'g@x.co', resend_email_id: 'r9', status: 'sent',
        sent_at: new Date().toISOString(), campaign_id: null,
      })
      const res = await webhook(
        post('/api/webhooks/resend', { type, data: { email_id: 'r9' } }, {
          'svix-id': '1', 'svix-timestamp': '1', 'svix-signature': '1',
        })
      )
      expect(res.status).toBe(200)
      expect(sub().status).toBe('unsubscribed')
      expect(db.table('email_opt_outs')[0]).toMatchObject({ email: 'g@x.co', source })
    })
  }

  it('counts complaints separately from bounces', async () => {
    db.table('email_campaigns').push({ id: 'c1', bounced_count: 0, complained_count: 0, unsubscribed_count: 0 })
    for (const [id, type] of [['b1', 'email.bounced'], ['c2', 'email.complained'], ['c3', 'email.complained']]) {
      db.table('email_logs').push({
        id, user_id: null, recipient_email: `${id}@x.co`, resend_email_id: id, status: 'sent',
        sent_at: new Date().toISOString(), campaign_id: 'c1',
      })
      await webhook(post('/api/webhooks/resend', { type, data: { email_id: id } }, {
        'svix-id': '1', 'svix-timestamp': '1', 'svix-signature': '1',
      }))
    }
    expect(db.table('email_campaigns')[0]).toMatchObject({ bounced_count: 1, complained_count: 2 })
  })
})
