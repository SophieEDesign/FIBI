import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase } from '../mocks/fake-supabase'

let db: ReturnType<typeof createFakeSupabase>
const send = vi.fn()
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))
vi.mock('@/lib/admin', () => ({
  getAdminSupabase: () => db.client,
  requireAdmin: async () => ({ userId: 'admin' }),
}))

import { POST as campaignTest } from '@/app/api/admin/emails/campaigns/[id]/send-test/route'
import { POST as templateTest } from '@/app/api/admin/emails/templates/[slug]/send-test/route'
import { wrapEmailWithLayout } from '@/lib/email-layout'

const USER = '11111111-1111-4111-8111-111111111111'
const req = (to: string) =>
  new NextRequest('https://www.fibi.world/x', { method: 'POST', body: JSON.stringify({ to }) })

beforeEach(() => {
  db = createFakeSupabase(
    {
      email_campaigns: [{ id: 'c1', name: 'News', template_slug: 'news', preview_text: 'Sneak peek', html_content: '<p>Hello</p>' }],
      email_templates: [{ slug: 'news', subject: 'News', html_content: '<p>Hello</p>' }],
      site_settings: [{ key: 'email_footer_address', value: 'FIBI Ltd, 1 High St' }],
    },
    [{ id: USER, email: 'sophie@x.co' }]
  )
  send.mockReset().mockResolvedValue({ data: { id: 'r1' }, error: null })
  vi.stubEnv('RESEND_API_KEY', 're_test')
  vi.stubEnv('EMAIL_UNSUB_SECRET', 'x'.repeat(40))
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.fibi.world')
})
afterEach(() => vi.unstubAllEnvs())

const routes = [
  ['campaign', (to: string) => campaignTest(req(to), { params: Promise.resolve({ id: 'c1' }) })],
  ['template', (to: string) => templateTest(req(to), { params: Promise.resolve({ slug: 'news' }) })],
] as const

describe('test sends', () => {
  for (const [name, run] of routes) {
    it(`gives a ${name} test to a non-account address a preview link and no token`, async () => {
      expect((await run('someone@elsewhere.co')).status).toBe(200)
      const payload = send.mock.calls[0][0]
      expect(payload.subject).toMatch(/^\[Test\] /)
      expect(payload.headers).toBeUndefined()
      expect(payload.html).toMatch(/href="https:\/\/www\.fibi\.world\/unsubscribe"[^>]*>Unsubscribe \(test preview\)</)
      expect(payload.html).not.toContain('token=')
      expect(payload.text).toContain('Unsubscribe (test preview) (https://www.fibi.world/unsubscribe)')
      expect(payload.text).toContain('FIBI Ltd, 1 High St')
      expect(payload.text).not.toContain('Sneak peek')
    })

    it(`uses the recipient's own unsubscribe link for a ${name} test to an account`, async () => {
      await run('sophie@x.co')
      const payload = send.mock.calls[0][0]
      expect(payload.headers['List-Unsubscribe']).toContain('token=')
      expect(payload.text).toContain('Unsubscribe (https://www.fibi.world/unsubscribe?token=')
      expect(payload.text).not.toContain('Unsubscribe: ')
    })
  }

  it('strips any real token from pre-wrapped test HTML', async () => {
    db.table('email_templates')[0].html_content = wrapEmailWithLayout('<p>Hello</p>', {
      unsubscribeUrl: 'https://www.fibi.world/unsubscribe?token=someone-else',
    })
    await routes[1][1]('someone@elsewhere.co')
    const payload = send.mock.calls[0][0]
    expect(payload.html).not.toContain('someone-else')
    expect(payload.html).toContain('Unsubscribe (test preview)')
    expect(payload.text).toContain('FIBI Ltd, 1 High St')
  })
})
