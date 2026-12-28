import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeSupabase } from '../mocks/fake-supabase'

let db: ReturnType<typeof createFakeSupabase>
const sendEmail = vi.fn()

vi.mock('@/lib/admin', () => ({ getAdminSupabase: () => db.client }))
vi.mock('@/lib/resend', () => ({ sendEmail: (args: unknown) => sendEmail(args) }))

import { resolveCampaignRecipients, GUEST_SCHEMA_MISSING } from '@/lib/campaign-audience'
import { runCampaignSend, runDueCampaigns, MISSING_FOOTER_MESSAGE } from '@/lib/run-email-campaigns'
import { runEmailAutomations, runOneOffSend, runSingleAutomation } from '@/lib/run-email-automations'
import { isPartlySent } from '@/lib/campaign-options'

const token = (n: number) => `0000000${n}-0000-4000-8000-000000000000`

function account(id: string, email: string) {
  return { id, email, created_at: '2026-01-01T00:00:00Z', email_confirmed_at: '2026-01-01T00:00:00Z' }
}

function setup(extra: Record<string, any[]> = {}) {
  db = createFakeSupabase(
    {
      profiles: [
        { id: 'u1', marketing_opt_in: true },
        { id: 'u2', marketing_opt_in: true },
        { id: 'u3', marketing_opt_in: false },
        { id: 'u4', marketing_opt_in: true },
      ],
      email_opt_outs: [
        { email: 'out@x.co', source: 'unsubscribe' },
        { email: 'blocked@x.co', source: 'bounce' },
      ],
      mailing_list_subscribers: [
        { email: 'guest@x.co', status: 'subscribed', unsubscribe_token: token(1) },
        { email: 'one@x.co', status: 'subscribed', unsubscribe_token: token(2) },
        { email: 'pending@x.co', status: 'pending', unsubscribe_token: token(3) },
        { email: 'gone@x.co', status: 'unsubscribed', unsubscribe_token: token(4) },
        { email: 'blocked@x.co', status: 'subscribed', unsubscribe_token: token(5) },
      ],
      site_settings: [{ key: 'email_footer_address', value: 'FIBI Ltd, 1 High St' }],
      email_templates: [{ slug: 'news', subject: 'News', html_content: '<a href="https://fibi.world/app">Go</a>' }],
      email_campaigns: [{ id: 'c1', name: 'Spring News', template_slug: 'news', status: 'draft', sent_count: 0 }],
      email_logs: [],
      ...extra,
    },
    [account('u1', 'One@x.co'), account('u2', 'two@x.co'), account('u3', 'three@x.co'), account('u4', 'out@x.co')]
  )
}

const campaign = () => db.table('email_campaigns')[0]
const sentTo = () => sendEmail.mock.calls.map(([args]) => args.to)

beforeEach(() => {
  setup()
  sendEmail.mockReset().mockResolvedValue({ id: 'r1' })
  vi.stubEnv('EMAIL_UNSUB_SECRET', 'x'.repeat(40))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('marketing eligibility', () => {
  it('excludes accounts that are not opted in or are suppressed', async () => {
    const list = await resolveCampaignRecipients(db.client, 'accounts', null)
    expect(list.map((r) => r.userId)).toEqual(['u1', 'u2'])
  })

  it('includes only subscribed, unsuppressed mailing-list addresses', async () => {
    const list = await resolveCampaignRecipients(db.client, 'mailing_list', null)
    expect(list.map((r) => r.email).sort()).toEqual(['guest@x.co', 'one@x.co'])
    expect(list.every((r) => r.userId === null)).toBe(true)
  })

  it('dedupes Both by email and prefers the account', async () => {
    const list = await resolveCampaignRecipients(db.client, 'both', null)
    expect(list.map((r) => r.email.toLowerCase()).sort()).toEqual(['guest@x.co', 'one@x.co', 'two@x.co'])
    expect(list.find((r) => r.email.toLowerCase() === 'one@x.co')?.userId).toBe('u1')
  })

  it('refuses guest audiences before the migration', async () => {
    db.missingColumns.add('mailing_list_subscribers.confirm_token')
    await expect(resolveCampaignRecipients(db.client, 'both', null)).rejects.toThrow(GUEST_SCHEMA_MISSING)
    await expect(resolveCampaignRecipients(db.client, 'accounts', null)).resolves.toHaveLength(2)
  })
})

describe('campaign sending', () => {
  it('lets only one of two simultaneous sends run', async () => {
    const results = await Promise.all([
      runCampaignSend('c1', { delayMs: 0 }),
      runCampaignSend('c1', { delayMs: 0 }),
    ])
    expect(results.map((r) => r.sent).sort()).toEqual([0, 2])
    expect(sendEmail).toHaveBeenCalledTimes(2)
    expect(campaign().status).toBe('sent')
    expect(sendEmail.mock.calls[0][0].html).toContain('utm_campaign=spring-news')
  })

  it('leaves a limited run resumable and does not resend', async () => {
    const first = await runCampaignSend('c1', { delayMs: 0, maxPerRun: 1 })
    expect(first.limitReached).toBe(true)
    expect(campaign().status).toBe('scheduled')
    expect(campaign().sent_count).toBe(1)
    expect(isPartlySent(campaign() as any)).toBe(true)

    const second = await runCampaignSend('c1', { delayMs: 0 })
    expect(second.sent).toBe(1)
    expect(second.skipped).toBe(1)
    expect(sentTo()).toEqual(['One@x.co', 'two@x.co'])
    expect(campaign().status).toBe('sent')
    expect(campaign().sent_count).toBe(2)
  })

  it('stops when time runs out', async () => {
    const result = await runCampaignSend('c1', { delayMs: 0, deadline: Date.now() - 1 })
    expect(result.limitReached).toBe(true)
    expect(campaign().status).toBe('scheduled')
  })

  it('skips people already sent when retrying a failed campaign', async () => {
    campaign().status = 'failed'
    db.table('email_logs').push({ id: 'l1', campaign_id: 'c1', user_id: 'u1', recipient_email: 'one@x.co', status: 'sent' })
    await runCampaignSend('c1', { delayMs: 0 })
    expect(sentTo()).toEqual(['two@x.co'])
    expect(campaign().sent_count).toBe(2)
  })

  it('resumes a campaign stuck in sending from the cron', async () => {
    Object.assign(campaign(), { status: 'sending', started_at: new Date(Date.now() - 20 * 60 * 1000).toISOString() })
    db.table('email_logs').push(
      { id: 'l1', campaign_id: 'c1', user_id: 'u1', status: 'sent' },
      { id: 'l2', campaign_id: 'c1', user_id: 'u2', status: 'sent' }
    )
    const { processed } = await runDueCampaigns()
    expect(processed).toBe(1)
    expect(sendEmail).not.toHaveBeenCalled()
    expect(campaign().status).toBe('sent')
    expect(campaign().sent_count).toBe(2)
  })

  it('sends to guests with mailing-list unsubscribe and logs them', async () => {
    campaign().filters = { audience: 'mailing_list' }
    await runCampaignSend('c1', { delayMs: 0 })
    const args = sendEmail.mock.calls[0][0]
    expect(args.userId).toBeUndefined()
    expect(args.unsubscribeUrl).toContain(`/unsubscribe?list=${token(1)}`)
    expect(args.listUnsubscribeUrl).toContain(`/api/mailing-list/unsubscribe?list=${token(1)}`)
    expect(db.table('email_logs')[0]).toMatchObject({ user_id: null, recipient_email: 'guest@x.co', status: 'sent' })
  })

  it('will not send without a footer address', async () => {
    db.tables.site_settings = [{ key: 'email_footer_address', value: '' }]
    const result = await runCampaignSend('c1', { delayMs: 0 })
    expect(result.errors).toEqual([MISSING_FOOTER_MESSAGE])
    expect(campaign().status).toBe('draft')
  })

  it('stops if a send cannot be recorded', async () => {
    db.failingInserts.add('email_logs')
    await runCampaignSend('c1', { delayMs: 0 })
    expect(sendEmail).toHaveBeenCalledTimes(1)
    expect(campaign().status).toBe('failed')
  })
})

describe('one-off sends', () => {
  it('skips people who had the same template in the last 24 hours', async () => {
    db.table('email_logs').push(
      { id: 'l1', user_id: 'u1', template_slug: 'news', status: 'sent', sent_at: new Date().toISOString() },
      { id: 'l2', user_id: 'u2', template_slug: 'news', status: 'sent', sent_at: '2026-01-01T00:00:00.000Z' }
    )
    const result = await runOneOffSend('news', null, { delayMs: 0 })
    expect(result.sent).toBe(1)
    expect(result.skippedRecent).toBe(1)
    expect(sentTo()).toEqual(['two@x.co'])
  })
})

describe('marketing email safety', () => {
  const automation = { id: 'a1', name: 'News', template_slug: 'news', trigger_type: 'user_confirmed', is_active: true, delay_hours: 0, conditions: {} }

  it('blocks campaigns, automations and one-off sends without a usable address', async () => {
    db.table('site_settings')[0].value = 'FIBI. United Kingdom'
    db.table('email_automations').push(automation)
    for (const result of [
      await runCampaignSend('c1', { delayMs: 0, resumeStuck: true }),
      await runEmailAutomations(),
      await runSingleAutomation('a1'),
      await runOneOffSend('news', null, { delayMs: 0 }),
    ]) {
      expect(result.errors).toEqual([MISSING_FOOTER_MESSAGE])
    }
    campaign().status = 'scheduled'
    campaign().scheduled_at = '2026-01-01T00:00:00Z'
    const due = await runDueCampaigns()
    expect(due.results[0].result.errors).toEqual([MISSING_FOOTER_MESSAGE])
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('asks for a plain-text part on every marketing send', async () => {
    await runCampaignSend('c1', { delayMs: 0 })
    db.tables.email_logs = []
    await runOneOffSend('news', null, { delayMs: 0 })
    db.tables.email_logs = []
    db.table('email_automations').push(automation)
    await runSingleAutomation('a1')
    expect(sendEmail.mock.calls.length).toBeGreaterThanOrEqual(6)
    expect(sendEmail.mock.calls.every(([args]) => args.plainTextFromHtml === true)).toBe(true)
  })
})
