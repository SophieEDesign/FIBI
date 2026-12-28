import { randomUUID } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getAdminSupabase } from '@/lib/admin'
import { sendMailingListConfirmEmail } from '@/lib/email-templates'
import { isDeliverySuppression, stampUnsubscribedLogs } from '@/lib/marketing-unsubscribe'
import { getSiteBaseUrl } from '@/lib/unsubscribe-token'

export type MailingListSource = 'popup' | 'footer' | 'admin' | 'import'

const CONFIRM_RESEND_MS = 10 * 60 * 1000
const CONFIRM_TTL_MS = 7 * 24 * 60 * 60 * 1000
const TOKEN_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const TRY_AGAIN = "That didn't work. Try again."

function normaliseEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function isValidMailingListEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

/** True once migration 092 (guest email logs and double opt-in) has been applied. */
export async function isGuestEmailSchemaReady(admin: SupabaseClient): Promise<boolean> {
  const { error } = await admin.from('mailing_list_subscribers').select('confirm_token').limit(1)
  return !error
}

async function readOptOutSource(admin: SupabaseClient, email: string) {
  const { data, error } = await admin
    .from('email_opt_outs')
    .select('source')
    .eq('email', email)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data?.source as string | undefined) ?? null
}

/**
 * Start double opt-in for the guest mailing list.
 * Stores the address as pending and emails a confirmation link. Nothing is subscribed here.
 */
export async function subscribeToMailingList(
  emailRaw: string,
  source: MailingListSource = 'popup'
): Promise<{ ok: boolean; error?: string }> {
  const email = normaliseEmail(emailRaw)
  if (!email || !isValidMailingListEmail(email)) {
    return { ok: false, error: 'Enter a valid email address.' }
  }

  const admin = getAdminSupabase()
  const now = new Date().toISOString()

  const { data: existing, error: lookupError } = await admin
    .from('mailing_list_subscribers')
    .select('id, status, confirm_token, confirm_sent_at')
    .eq('email', email)
    .maybeSingle()

  if (lookupError) {
    console.error('[mailing-list] lookup', lookupError)
    return { ok: false, error: TRY_AGAIN }
  }

  if (existing?.status === 'subscribed') return { ok: true }

  let optOutSource: string | null
  try {
    optOutSource = await readOptOutSource(admin, email)
  } catch (err) {
    console.error('[mailing-list] opt-out lookup', err)
    return { ok: false, error: TRY_AGAIN }
  }
  if (isDeliverySuppression(optOutSource)) return { ok: true }

  const lastSent = existing?.confirm_sent_at ? Date.parse(existing.confirm_sent_at) : NaN
  if (existing?.status === 'pending' && Number.isFinite(lastSent) && Date.now() - lastSent < CONFIRM_RESEND_MS) {
    return { ok: true }
  }

  const confirmToken = randomUUID()
  const pending = {
    status: 'pending',
    source,
    confirm_token: confirmToken,
    confirm_sent_at: now,
    updated_at: now,
  }
  const { error: writeError } = existing
    ? await admin.from('mailing_list_subscribers').update(pending).eq('id', existing.id)
    : await admin.from('mailing_list_subscribers').insert({ email, ...pending })

  if (writeError) {
    console.error('[mailing-list] pending write', writeError)
    return { ok: false, error: TRY_AGAIN }
  }

  try {
    await sendMailingListConfirmEmail({ to: email, confirmUrl: buildMailingListConfirmUrl(confirmToken) })
  } catch (err) {
    console.error('[mailing-list] confirmation email', err)
    await admin
      .from('mailing_list_subscribers')
      .update({ confirm_token: null, confirm_sent_at: null })
      .eq('confirm_token', confirmToken)
    return { ok: false, error: TRY_AGAIN }
  }

  return { ok: true }
}

/** Finish double opt-in from the emailed link. */
export async function confirmMailingListSubscription(
  token: string
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = token.trim()
  const invalid = { ok: false, error: 'That link is not valid.' }
  if (!TOKEN_PATTERN.test(trimmed)) return invalid

  const admin = getAdminSupabase()
  const now = new Date().toISOString()

  const { data: row, error: lookupError } = await admin
    .from('mailing_list_subscribers')
    .select('id, email, status, confirm_sent_at')
    .eq('confirm_token', trimmed)
    .maybeSingle()

  if (lookupError) {
    console.error('[mailing-list] confirm lookup', lookupError)
    return { ok: false, error: TRY_AGAIN }
  }
  if (!row || row.status !== 'pending') return invalid

  const sentAt = row.confirm_sent_at ? Date.parse(row.confirm_sent_at) : NaN
  if (!Number.isFinite(sentAt) || Date.now() - sentAt > CONFIRM_TTL_MS) return invalid

  let optOutSource: string | null
  try {
    optOutSource = await readOptOutSource(admin, row.email)
  } catch (err) {
    console.error('[mailing-list] confirm opt-out lookup', err)
    return { ok: false, error: TRY_AGAIN }
  }
  if (isDeliverySuppression(optOutSource)) return invalid

  const { data: updated, error: updateError } = await admin
    .from('mailing_list_subscribers')
    .update({
      status: 'subscribed',
      subscribed_at: now,
      confirmed_at: now,
      unsubscribed_at: null,
      confirm_token: null,
      updated_at: now,
    })
    .eq('id', row.id)
    .eq('confirm_token', trimmed)
    .eq('status', 'pending')
    .select('id')

  if (updateError) {
    console.error('[mailing-list] confirm update', updateError)
    return { ok: false, error: TRY_AGAIN }
  }
  if (!updated?.length) return invalid

  if (optOutSource) {
    const { error: clearError } = await admin
      .from('email_opt_outs')
      .delete()
      .eq('email', row.email)
      .not('source', 'in', '(bounce,complaint)')
    if (clearError) console.error('[mailing-list] clear opt-out', clearError)
  }

  return { ok: true }
}

export async function unsubscribeFromMailingListByToken(
  token: string
): Promise<{ ok: boolean; alreadyUnsubscribed: boolean; error?: string }> {
  const trimmed = token.trim()
  if (!TOKEN_PATTERN.test(trimmed)) {
    return { ok: false, alreadyUnsubscribed: false, error: 'That link is not valid.' }
  }

  const admin = getAdminSupabase()
  const now = new Date().toISOString()

  const { data: row, error: lookupError } = await admin
    .from('mailing_list_subscribers')
    .select('id, email, status')
    .eq('unsubscribe_token', trimmed)
    .maybeSingle()

  if (lookupError) {
    console.error('[mailing-list] unsub lookup', lookupError)
    return { ok: false, alreadyUnsubscribed: false, error: TRY_AGAIN }
  }

  if (!row) {
    return { ok: false, alreadyUnsubscribed: false, error: 'That link is not valid.' }
  }

  if (row.status === 'unsubscribed') {
    return { ok: true, alreadyUnsubscribed: true }
  }

  // Also suppress account marketing for this address. Keep any existing suppression source.
  const { error: optOutError } = await admin.from('email_opt_outs').upsert(
    {
      email: row.email,
      opted_out_at: now,
      source: 'unsubscribe',
    },
    { onConflict: 'email', ignoreDuplicates: true }
  )
  if (optOutError) {
    console.error('[mailing-list] unsub opt-out', optOutError)
    return { ok: false, alreadyUnsubscribed: false, error: TRY_AGAIN }
  }

  const { error: updateError } = await admin
    .from('mailing_list_subscribers')
    .update({
      status: 'unsubscribed',
      unsubscribed_at: now,
      updated_at: now,
    })
    .eq('id', row.id)

  if (updateError) {
    console.error('[mailing-list] unsub update', updateError)
    return { ok: false, alreadyUnsubscribed: false, error: TRY_AGAIN }
  }

  await stampUnsubscribedLogs({ email: row.email }, now)

  return { ok: true, alreadyUnsubscribed: false }
}

export function buildMailingListUnsubscribeUrl(unsubscribeToken: string): string {
  return `${getSiteBaseUrl()}/unsubscribe?list=${encodeURIComponent(unsubscribeToken)}`
}

/** One-click endpoint for the List-Unsubscribe header. */
export function buildMailingListUnsubscribeApiUrl(unsubscribeToken: string): string {
  return `${getSiteBaseUrl()}/api/mailing-list/unsubscribe?list=${encodeURIComponent(unsubscribeToken)}`
}

export function buildMailingListConfirmUrl(confirmToken: string): string {
  return `${getSiteBaseUrl()}/mailing-list/confirm?token=${encodeURIComponent(confirmToken)}`
}
