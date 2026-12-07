import { getAdminSupabase } from '@/lib/admin'
import { getSiteBaseUrl } from '@/lib/unsubscribe-token'

export type MailingListSource = 'popup' | 'footer' | 'admin' | 'import'

function normaliseEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function isValidMailingListEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

/**
 * Explicit consent signup for the guest mailing list.
 * Re-subscribes if previously unsubscribed. Clears email_opt_outs for this address
 * because this form is fresh marketing consent (PECR).
 */
export async function subscribeToMailingList(
  emailRaw: string,
  source: MailingListSource = 'popup'
): Promise<{ ok: boolean; alreadySubscribed: boolean; error?: string }> {
  const email = normaliseEmail(emailRaw)
  if (!email || !isValidMailingListEmail(email)) {
    return { ok: false, alreadySubscribed: false, error: 'Enter a valid email address.' }
  }

  const admin = getAdminSupabase()
  const now = new Date().toISOString()

  const { data: existing, error: lookupError } = await admin
    .from('mailing_list_subscribers')
    .select('id, status')
    .eq('email', email)
    .maybeSingle()

  if (lookupError) {
    console.error('[mailing-list] lookup', lookupError)
    return { ok: false, alreadySubscribed: false, error: "That didn't work. Try again." }
  }

  if (existing?.status === 'subscribed') {
    return { ok: true, alreadySubscribed: true }
  }

  if (existing) {
    const { error: updateError } = await admin
      .from('mailing_list_subscribers')
      .update({
        status: 'subscribed',
        source,
        subscribed_at: now,
        unsubscribed_at: null,
        updated_at: now,
      })
      .eq('id', existing.id)

    if (updateError) {
      console.error('[mailing-list] resubscribe', updateError)
      return { ok: false, alreadySubscribed: false, error: "That didn't work. Try again." }
    }
  } else {
    const { error: insertError } = await admin.from('mailing_list_subscribers').insert({
      email,
      source,
      status: 'subscribed',
      subscribed_at: now,
      updated_at: now,
    })

    if (insertError) {
      console.error('[mailing-list] insert', insertError)
      return { ok: false, alreadySubscribed: false, error: "That didn't work. Try again." }
    }
  }

  // Fresh consent — clear any prior suppression for this email.
  const { error: optOutDeleteError } = await admin.from('email_opt_outs').delete().eq('email', email)
  if (optOutDeleteError) {
    console.error('[mailing-list] clear opt-out', optOutDeleteError)
  }

  return { ok: true, alreadySubscribed: false }
}

export async function unsubscribeFromMailingListByToken(
  token: string
): Promise<{ ok: boolean; alreadyUnsubscribed: boolean; error?: string }> {
  const trimmed = token.trim()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(trimmed)) {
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
    return { ok: false, alreadyUnsubscribed: false, error: "That didn't work. Try again." }
  }

  if (!row) {
    return { ok: false, alreadyUnsubscribed: false, error: 'That link is not valid.' }
  }

  if (row.status === 'unsubscribed') {
    return { ok: true, alreadyUnsubscribed: true }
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
    return { ok: false, alreadyUnsubscribed: false, error: "That didn't work. Try again." }
  }

  // Also suppress account marketing for this address if present.
  await admin.from('email_opt_outs').upsert(
    {
      email: row.email,
      opted_out_at: now,
      source: 'unsubscribe',
    },
    { onConflict: 'email' }
  )

  return { ok: true, alreadyUnsubscribed: false }
}

export function buildMailingListUnsubscribeUrl(unsubscribeToken: string): string {
  return `${getSiteBaseUrl()}/unsubscribe?list=${encodeURIComponent(unsubscribeToken)}`
}
