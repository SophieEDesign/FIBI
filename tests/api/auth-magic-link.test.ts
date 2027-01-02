import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const sendBrandedMagicLink = vi.fn()
const sendBrandedPasswordReset = vi.fn()

vi.mock('@/lib/auth-emails', async () => {
  const actual = await vi.importActual<typeof import('@/lib/auth-emails')>('@/lib/auth-emails')
  return {
    ...actual,
    sendBrandedMagicLink: (...args: unknown[]) => sendBrandedMagicLink(...args),
    sendBrandedPasswordReset: (...args: unknown[]) => sendBrandedPasswordReset(...args),
  }
})

import { POST as magicLink } from '@/app/api/auth/magic-link/route'
import { POST as forgotPassword } from '@/app/api/auth/forgot-password/route'

function post(path: string, body: unknown, ip: string) {
  return new NextRequest(`https://www.fibi.world${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify(body),
  })
}

describe('branded auth email routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sendBrandedMagicLink.mockResolvedValue(undefined)
    sendBrandedPasswordReset.mockResolvedValue(undefined)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sends a magic link without returning the token', async () => {
    const res = await magicLink(post('/api/auth/magic-link', { email: 'a@example.com', next: '/app' }, '1.1.1.1'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(sendBrandedMagicLink).toHaveBeenCalledWith({
      email: 'a@example.com',
      origin: 'https://www.fibi.world',
      next: '/app',
    })
  })

  it('rejects an invalid magic-link email', async () => {
    const res = await magicLink(post('/api/auth/magic-link', { email: 'not-an-email' }, '1.1.1.2'))
    expect(res.status).toBe(400)
    expect(sendBrandedMagicLink).not.toHaveBeenCalled()
  })

  it('sends a password reset without revealing whether the account exists', async () => {
    const res = await forgotPassword(post('/api/auth/forgot-password', { email: 'a@example.com' }, '1.1.1.3'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(sendBrandedPasswordReset).toHaveBeenCalledWith({
      email: 'a@example.com',
      origin: 'https://www.fibi.world',
    })
  })
})
