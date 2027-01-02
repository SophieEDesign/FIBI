import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { wrapEmailWithLayout } from '@/lib/email-layout'
import { getMagicLinkEmailTemplate } from '@/lib/email-templates'

const generateLink = vi.fn()
const createUser = vi.fn()
const sendMagicLinkEmail = vi.fn()
const sendPasswordResetEmail = vi.fn()

vi.mock('@/lib/admin', () => ({
  getAdminSupabase: () => ({
    auth: { admin: { generateLink, createUser } },
  }),
}))

vi.mock('@/lib/email-templates', async () => {
  const actual = await vi.importActual<typeof import('@/lib/email-templates')>('@/lib/email-templates')
  return {
    ...actual,
    sendMagicLinkEmail: (...args: unknown[]) => sendMagicLinkEmail(...args),
    sendPasswordResetEmail: (...args: unknown[]) => sendPasswordResetEmail(...args),
  }
})

import { buildAuthCallbackUrl, sendBrandedMagicLink, sendBrandedPasswordReset } from '@/lib/auth-emails'

describe('branded auth emails', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sendMagicLinkEmail.mockResolvedValue({ id: 'm1' })
    sendPasswordResetEmail.mockResolvedValue({ id: 'r1' })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('wraps the magic-link body in the FIBI shell', () => {
    const html = wrapEmailWithLayout(
      getMagicLinkEmailTemplate({ loginUrl: 'https://www.fibi.world/auth/callback?token_hash=abc&type=magiclink' }),
      { includeUnsubscribe: false }
    )
    expect(html).toContain('data-fibi-email-layout="1"')
    expect(html).toContain('https://www.fibi.world/fibi-mark.png')
    expect(html).toContain('Sign in to FIBI')
    expect(html).toContain('background:#2E9EE8')
    expect(html).not.toContain('Your login link')
  })

  it('builds a same-origin callback with a safe next path', () => {
    expect(
      buildAuthCallbackUrl('https://www.fibi.world', {
        tokenHash: 'hash+1',
        type: 'magiclink',
        next: '/board/cornwall?save=1',
      })
    ).toBe(
      'https://www.fibi.world/auth/callback?token_hash=hash%2B1&type=magiclink&next=%2Fboard%2Fcornwall%3Fsave%3D1'
    )
    expect(
      buildAuthCallbackUrl('https://www.fibi.world', {
        tokenHash: 'abc',
        type: 'magiclink',
        next: 'https://evil.example',
      })
    ).toBe('https://www.fibi.world/auth/callback?token_hash=abc&type=magiclink')
  })

  it('creates a missing user, then emails a branded magic link', async () => {
    generateLink
      .mockResolvedValueOnce({ data: null, error: { message: 'User not found', status: 404 } })
      .mockResolvedValueOnce({
        data: { properties: { hashed_token: 'tok_new' } },
        error: null,
      })
    createUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null })

    await sendBrandedMagicLink({
      email: 'New@Example.com',
      origin: 'https://www.fibi.world',
      next: '/app',
    })

    expect(createUser).toHaveBeenCalledWith({ email: 'new@example.com', email_confirm: true })
    expect(sendMagicLinkEmail).toHaveBeenCalledWith({
      to: 'new@example.com',
      loginUrl: 'https://www.fibi.world/auth/callback?token_hash=tok_new&type=magiclink&next=%2Fapp',
    })
  })

  it('does not send a reset email when the account is missing', async () => {
    generateLink.mockResolvedValue({ data: null, error: { message: 'User not found', status: 404 } })
    await sendBrandedPasswordReset({ email: 'nobody@example.com', origin: 'https://www.fibi.world' })
    expect(sendPasswordResetEmail).not.toHaveBeenCalled()
  })
})
