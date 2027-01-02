/**
 * Branded auth emails. Supabase still issues the one-time token;
 * FIBI sends the message through the shared email shell.
 */

import { getAdminSupabase } from '@/lib/admin'
import { safeRedirectPath } from '@/lib/auth-redirect'
import { sendMagicLinkEmail, sendPasswordResetEmail } from '@/lib/email-templates'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidAuthEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim())
}

function isMissingUserError(error: { message?: string; status?: number } | null): boolean {
  if (!error) return false
  if (error.status === 404) return true
  const message = (error.message || '').toLowerCase()
  return message.includes('user not found') || message.includes('unable to find user')
}

function isExistingUserError(error: { message?: string } | null): boolean {
  const message = (error?.message || '').toLowerCase()
  return message.includes('already') || message.includes('registered') || message.includes('exists')
}

export function buildAuthCallbackUrl(
  origin: string,
  opts: { tokenHash: string; type: string; next?: string | null }
): string {
  const url = new URL('/auth/callback', origin.replace(/\/+$/, ''))
  url.searchParams.set('token_hash', opts.tokenHash)
  url.searchParams.set('type', opts.type)
  const next = safeRedirectPath(opts.next)
  if (next) url.searchParams.set('next', next)
  return url.toString()
}

async function generateHashedToken(
  type: 'magiclink' | 'recovery',
  email: string,
  redirectTo: string
): Promise<string | null> {
  const admin = getAdminSupabase()
  const { data, error } = await admin.auth.admin.generateLink({
    type,
    email,
    options: { redirectTo },
  })
  if (error) {
    if (isMissingUserError(error)) return null
    throw new Error(error.message || 'Could not create a sign-in link.')
  }
  const hashed = data?.properties?.hashed_token
  if (!hashed) throw new Error('Could not create a sign-in link.')
  return hashed
}

async function ensureMagicLinkUser(email: string): Promise<void> {
  const admin = getAdminSupabase()
  const { error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
  })
  if (error && !isExistingUserError(error)) {
    throw new Error(error.message || 'Could not create an account.')
  }
}

export async function sendBrandedMagicLink(opts: {
  email: string
  origin: string
  next?: string | null
}): Promise<void> {
  const email = opts.email.trim().toLowerCase()
  const redirectTo = new URL('/auth/callback', opts.origin.replace(/\/+$/, '')).toString()
  let hashed = await generateHashedToken('magiclink', email, redirectTo)
  if (!hashed) {
    await ensureMagicLinkUser(email)
    hashed = await generateHashedToken('magiclink', email, redirectTo)
  }
  if (!hashed) throw new Error('Could not create a sign-in link.')

  const loginUrl = buildAuthCallbackUrl(opts.origin, {
    tokenHash: hashed,
    type: 'magiclink',
    next: opts.next,
  })
  await sendMagicLinkEmail({ to: email, loginUrl })
}

export async function sendBrandedPasswordReset(opts: {
  email: string
  origin: string
}): Promise<void> {
  const email = opts.email.trim().toLowerCase()
  const redirectTo = new URL('/auth/callback?type=recovery', opts.origin.replace(/\/+$/, '')).toString()
  const hashed = await generateHashedToken('recovery', email, redirectTo)
  // Same response whether or not the account exists.
  if (!hashed) return

  const resetUrl = buildAuthCallbackUrl(opts.origin, {
    tokenHash: hashed,
    type: 'recovery',
  })
  await sendPasswordResetEmail({ to: email, resetUrl })
}
