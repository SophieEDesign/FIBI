import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase } from '../mocks/fake-supabase'

let db: ReturnType<typeof createFakeSupabase>
let sessionUser: any
const sendEmail = vi.fn()

vi.mock('@/lib/admin', () => ({ getAdminSupabase: () => db.client }))
vi.mock('@/lib/resend', () => ({ sendEmail: (args: unknown) => sendEmail(args) }))
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ user: sessionUser, userId: sessionUser.id }) }))
vi.mock('@/lib/signupProtection', () => ({
  validateEmailPattern: () => ({ valid: true }),
  validateRateLimit: async () => ({ allowed: true }),
  validateCaptcha: async () => ({ valid: true }),
  logBlockedAttempt: async () => {},
  recordSignupAttempt: async () => {},
}))
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { exchangeCodeForSession: async () => ({ error: null, data: { session: { user: sessionUser } } }) },
    from: (name: string) => db.client.from(name),
  }),
}))

import { POST as signup } from '@/app/api/auth/signup/route'
import { GET as callback } from '@/app/auth/callback/route'
import { POST as upgrade } from '@/app/api/auth/getting-started/route'
import { GETTING_STARTED_EMAIL_SUBJECT } from '@/lib/email-templates'
import { MARKETING_PROMPT_COOKIE } from '@/lib/marketing-prompt'

const gettingStarted = () => sendEmail.mock.calls.filter(([a]) => a.subject === GETTING_STARTED_EMAIL_SUBJECT)
const visitCallback = () => callback(new NextRequest('https://www.fibi.world/auth/callback?code=abc'))
const callUpgrade = () => upgrade(new NextRequest('https://www.fibi.world/api/auth/getting-started', { method: 'POST' }))

function addUser(overrides: Record<string, unknown> = {}) {
  sessionUser = {
    id: 'u1', email: 'new@x.co', created_at: new Date().toISOString(),
    email_confirmed_at: new Date().toISOString(), app_metadata: { provider: 'google' }, ...overrides,
  }
  db.users.push(sessionUser)
  db.table('profiles').push({ id: 'u1', welcome_email_sent: false, email_verified_at: null })
  return sessionUser
}

beforeEach(() => {
  db = createFakeSupabase({ profiles: [], email_logs: [] }, [])
  sendEmail.mockReset().mockResolvedValue({ id: 'r1' })
  vi.stubEnv('CONFIRM_EMAIL_SECRET', 'c'.repeat(40))
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('getting-started email', () => {
  it('sends once after password sign-up', async () => {
    const res = await signup(new NextRequest('https://www.fibi.world/api/auth/signup', {
      method: 'POST', body: JSON.stringify({ email: 'pw@x.co', password: 'secret1' }),
    }))
    expect(res.status).toBe(200)
    expect(gettingStarted()).toHaveLength(1)
    const email = gettingStarted()[0][0]
    expect(email.transactional).toBe(true)
    expect(email.html).toContain('/collections')
    expect(email.html).toContain('/app/add')
    expect(email.html).not.toMatch(/updates|offer|newsletter/i)
    expect(db.table('profiles')[0].welcome_email_sent).toBe(true)

    sessionUser = db.users[0]
    await visitCallback()
    expect(gettingStarted()).toHaveLength(1)
  })

  for (const provider of ['google', 'email']) {
    it(`sends once on the first ${provider} callback sign-in`, async () => {
      addUser({ app_metadata: { provider } })
      const res = await visitCallback()
      expect(res.cookies.get(MARKETING_PROMPT_COOKIE)?.value).toBe('1')
      await visitCallback()
      expect(gettingStarted()).toHaveLength(1)
    })
  }

  it('does not email existing accounts', async () => {
    addUser({ created_at: '2025-01-01T00:00:00Z' })
    await visitCallback()
    await callUpgrade()
    expect(gettingStarted()).toHaveLength(0)
  })

  it('sends once after an anonymous upgrade', async () => {
    const user = addUser({ email: undefined, is_anonymous: true, created_at: '2025-01-01T00:00:00Z', app_metadata: {} })
    await callUpgrade()
    expect(gettingStarted()).toHaveLength(0)
    Object.assign(user, { email: 'up@x.co', is_anonymous: false })
    await callUpgrade()
    await callUpgrade()
    expect(gettingStarted()).toHaveLength(1)
  })

  it('sends on the callback when an upgrade needs confirmation', async () => {
    const user = addUser({ email: undefined, is_anonymous: true, created_at: '2025-01-01T00:00:00Z', app_metadata: {} })
    await callUpgrade()
    Object.assign(user, { email: 'up@x.co', is_anonymous: false })
    await visitCallback()
    expect(gettingStarted()).toHaveLength(1)
  })

  it('leaves the flag unset when sending fails', async () => {
    addUser()
    sendEmail.mockRejectedValueOnce(new Error('down'))
    const res = await visitCallback()
    expect(res.status).toBe(307)
    expect(db.table('profiles')[0].welcome_email_sent).toBe(false)
  })
})
