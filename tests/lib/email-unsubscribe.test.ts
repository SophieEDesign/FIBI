import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const send = vi.fn()
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))
vi.mock('@/lib/site-settings', () => ({ getEmailFooterAddress: async () => 'FIBI Ltd, 1 High St' }))

import { sendEmail } from '@/lib/resend'
import { wrapEmailWithLayout } from '@/lib/email-layout'
import { createUnsubscribeToken, verifyUnsubscribeToken } from '@/lib/unsubscribe-token'
import { buildMailingListUnsubscribeApiUrl, buildMailingListUnsubscribeUrl } from '@/lib/mailing-list'

const LIST_TOKEN = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  send.mockReset().mockResolvedValue({ data: { id: 'r1' }, error: null })
  vi.stubEnv('RESEND_API_KEY', 're_test')
  vi.stubEnv('EMAIL_UNSUB_SECRET', 'x'.repeat(40))
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.fibi.world')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('unsubscribe', () => {
  it('verifies signed tokens and rejects tampered ones', () => {
    const token = createUnsubscribeToken('user-1')
    expect(verifyUnsubscribeToken(token)).toBe('user-1')
    expect(verifyUnsubscribeToken(`${token}x`)).toBeNull()
    expect(verifyUnsubscribeToken('nope')).toBeNull()
  })

  it('adds account unsubscribe links and headers', async () => {
    await sendEmail({ to: 'a@b.co', subject: 's', html: '<p>Hi</p>', text: 'Hi', userId: 'user-1' })
    const payload = send.mock.calls[0][0]
    expect(payload.headers['List-Unsubscribe']).toMatch(/^<https:\/\/www\.fibi\.world\/api\/unsubscribe\?token=/)
    expect(payload.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    expect(payload.html).toContain('/unsubscribe?token=')
    expect(payload.text).toContain('Unsubscribe: https://www.fibi.world/unsubscribe?token=')
  })

  it('adds mailing-list unsubscribe links and headers', async () => {
    const unsubscribeUrl = buildMailingListUnsubscribeUrl(LIST_TOKEN)
    expect(unsubscribeUrl).toBe(`https://www.fibi.world/unsubscribe?list=${LIST_TOKEN}`)
    await sendEmail({
      to: 'g@b.co', subject: 's', html: '<p>Hi</p>', unsubscribeUrl,
      listUnsubscribeUrl: buildMailingListUnsubscribeApiUrl(LIST_TOKEN),
    })
    const payload = send.mock.calls[0][0]
    expect(payload.headers['List-Unsubscribe']).toBe(
      `<https://www.fibi.world/api/mailing-list/unsubscribe?list=${LIST_TOKEN}>`
    )
    expect(payload.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    expect(payload.html).toContain(unsubscribeUrl)
  })

  it('refuses to send marketing email without a signing secret', async () => {
    vi.stubEnv('EMAIL_UNSUB_SECRET', '')
    vi.stubEnv('CONFIRM_EMAIL_SECRET', '')
    await expect(sendEmail({ to: 'a@b.co', subject: 's', html: '<p>Hi</p>', userId: 'u' })).rejects.toThrow(
      /unsubscribe/
    )
    expect(send).not.toHaveBeenCalled()
  })

  it('replaces the generic link in pre-wrapped HTML', async () => {
    const html = wrapEmailWithLayout('<p>Hi</p>')
    await sendEmail({ to: 'a@b.co', subject: 's', html, userId: 'user-1' })
    const sent = send.mock.calls[0][0].html as string
    expect(sent).toContain('/unsubscribe?token=')
    expect(sent).not.toContain('/unsubscribe"')
  })

  it('keeps the footer address on service email without an unsubscribe link', async () => {
    await sendEmail({ to: 'a@b.co', subject: 's', html: '<p>Hi</p>', text: 'Hi', transactional: true })
    const payload = send.mock.calls[0][0]
    expect(payload.html).toContain('FIBI Ltd, 1 High St')
    expect(payload.html).not.toContain('/unsubscribe')
    expect(payload.headers).toBeUndefined()
    expect(payload.text).toContain('FIBI Ltd, 1 High St')
  })
})
