import { getAdminSupabase } from '@/lib/admin'
import { isMissingSchema } from '@/lib/schema-errors'

export type OptOutSource = 'unsubscribe' | 'preferences' | 'complaint' | 'bounce' | 'admin'

export type OptInSource = 'signup' | 'prompt' | 'preferences' | 'admin_recorded'

function normaliseEmail(email: string): string {
  return email.trim().toLowerCase()
}

/**
 * Opt a user out of marketing email permanently by user id.
 * Writes email_opt_outs (PECR record), sets profiles.marketing_opt_in = false,
 * and stamps recent email_logs / campaign counts.
 */
export async function applyMarketingUnsubscribe(
  userId: string,
  source: OptOutSource = 'unsubscribe'
): Promise<{ ok: boolean; alreadyOptedOut: boolean }> {
  const admin = getAdminSupabase()
  const now = new Date().toISOString()

  const { data: authData, error: authError } = await admin.auth.admin.getUserById(userId)
  if (authError) {
    console.error('[unsubscribe] auth lookup', authError)
  }
  const emailRaw = authData?.user?.email ?? null
  const email = emailRaw ? normaliseEmail(emailRaw) : null

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('marketing_opt_in')
    .eq('id', userId)
    .maybeSingle()

  if (profileError) {
    console.error('[unsubscribe] profile lookup', profileError)
    return { ok: false, alreadyOptedOut: false }
  }

  let alreadyOptedOut = profile?.marketing_opt_in === false

  if (email) {
    const { data: existingOptOut } = await admin
      .from('email_opt_outs')
      .select('email, source')
      .eq('email', email)
      .maybeSingle()
    if (existingOptOut) alreadyOptedOut = true

    const { error: optOutError } = await admin.from('email_opt_outs').upsert(
      {
        email,
        user_id: userId,
        opted_out_at: now,
        source: isDeliverySuppression(existingOptOut?.source) ? existingOptOut!.source : source,
      },
      { onConflict: 'email' }
    )
    if (optOutError) {
      console.error('[unsubscribe] email_opt_outs upsert', optOutError)
      return { ok: false, alreadyOptedOut: false }
    }

    // The same address on the guest mailing list stops too.
    await admin
      .from('mailing_list_subscribers')
      .update({ status: 'unsubscribed', unsubscribed_at: now, updated_at: now })
      .eq('email', email)
      .neq('status', 'unsubscribed')
  }

  if (profile) {
    if (profile.marketing_opt_in !== false) {
      const { error: updateError } = await admin
        .from('profiles')
        .update({
          marketing_opt_in: false,
          marketing_opted_out_at: now,
          updated_at: now,
        })
        .eq('id', userId)

      if (updateError) {
        console.error('[unsubscribe] profile update', updateError)
        return { ok: false, alreadyOptedOut: false }
      }
    } else if (!profile.marketing_opt_in) {
      // Ensure timestamp exists even if already opted out
      await admin
        .from('profiles')
        .update({ marketing_opted_out_at: now, updated_at: now })
        .eq('id', userId)
        .is('marketing_opted_out_at', null)
    }
  } else {
    // Profile row missing — still create a minimal opt-out marker on profiles if possible
    const { error: insertError } = await admin.from('profiles').upsert(
      {
        id: userId,
        marketing_opt_in: false,
        marketing_opted_out_at: now,
        updated_at: now,
      },
      { onConflict: 'id' }
    )
    if (insertError) {
      console.error('[unsubscribe] profile upsert', insertError)
      // email_opt_outs may still have been written — treat as partial success if email stored
      if (!email) return { ok: false, alreadyOptedOut: false }
    }
  }

  // Without an email and without a profile write, we have no durable record
  if (!email && !profile) {
    console.error('[unsubscribe] no email and no profile for', userId)
    return { ok: false, alreadyOptedOut: false }
  }

  await stampUnsubscribedLogs({ userId }, now)

  return { ok: true, alreadyOptedOut }
}

/** Bounce and complaint suppressions are never downgraded or cleared by the mailing list. */
export function isDeliverySuppression(source: string | null | undefined): boolean {
  return source === 'bounce' || source === 'complaint'
}

/** Mark recent sends as unsubscribed and bump campaign counts. Guests are matched by email. */
export async function stampUnsubscribedLogs(
  recipient: { userId: string } | { email: string },
  now: string
): Promise<void> {
  const admin = getAdminSupabase()
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString()

  const base = admin.from('email_logs').select('id, campaign_id')
  const matched =
    'userId' in recipient
      ? base.eq('user_id', recipient.userId)
      : base.is('user_id', null).eq('recipient_email', normaliseEmail(recipient.email))
  const { data: recentLogs } = await matched
    .eq('status', 'sent')
    .is('unsubscribed_at', null)
    .gte('sent_at', since)

  if (!recentLogs?.length) return
  const ids = recentLogs.map((r: { id: string }) => r.id)
  await admin.from('email_logs').update({ unsubscribed_at: now }).in('id', ids)

  const campaignIds = [
    ...new Set(
      recentLogs
        .map((r: { campaign_id: string | null }) => r.campaign_id)
        .filter((id): id is string => typeof id === 'string')
    ),
  ]
  for (const campaignId of campaignIds) {
    const { data: camp } = await admin
      .from('email_campaigns')
      .select('unsubscribed_count')
      .eq('id', campaignId)
      .maybeSingle()
    if (camp) {
      await admin
        .from('email_campaigns')
        .update({ unsubscribed_count: (camp.unsubscribed_count ?? 0) + 1 })
        .eq('id', campaignId)
    }
  }
}

/** Suppress a guest address after a bounce or complaint. */
export async function applyGuestSuppression(
  emailRaw: string,
  source: 'bounce' | 'complaint'
): Promise<{ ok: boolean }> {
  const email = normaliseEmail(emailRaw)
  if (!email) return { ok: false }
  const admin = getAdminSupabase()
  const now = new Date().toISOString()

  const { error: optOutError } = await admin
    .from('email_opt_outs')
    .upsert({ email, opted_out_at: now, source }, { onConflict: 'email' })
  if (optOutError) {
    console.error('[suppression] guest email_opt_outs upsert', optOutError)
    return { ok: false }
  }

  const { error: listError } = await admin
    .from('mailing_list_subscribers')
    .update({ status: 'unsubscribed', unsubscribed_at: now, updated_at: now })
    .eq('email', email)
  if (listError) {
    console.error('[suppression] guest mailing list update', listError)
    return { ok: false }
  }

  await stampUnsubscribedLogs({ email }, now)
  return { ok: true }
}

/**
 * Explicit re-consent: clear suppression list entry and turn marketing back on.
 */
export async function applyMarketingOptIn(
  userId: string,
  source: OptInSource = 'preferences'
): Promise<{ ok: boolean }> {
  const admin = getAdminSupabase()
  const now = new Date().toISOString()

  const { data: authData } = await admin.auth.admin.getUserById(userId)
  const email = authData?.user?.email ? normaliseEmail(authData.user.email) : null

  if (email) {
    const { error: deleteError } = await admin.from('email_opt_outs').delete().eq('email', email)
    if (deleteError) {
      console.error('[opt-in] email_opt_outs delete', deleteError)
      return { ok: false }
    }
  }

  const optIn = {
    marketing_opt_in: true,
    marketing_opted_out_at: null,
    updated_at: now,
  }
  let { error: updateError } = await admin
    .from('profiles')
    .update({ ...optIn, marketing_opt_in_at: now, marketing_opt_in_source: source })
    .eq('id', userId)
  if (isMissingSchema(updateError)) {
    // Before migration 096 there is nowhere to record the consent yet.
    ;({ error: updateError } = await admin.from('profiles').update(optIn).eq('id', userId))
  }

  if (updateError) {
    console.error('[opt-in] profile update', updateError)
    return { ok: false }
  }

  return { ok: true }
}

/** True if this email is on the suppression list. */
export async function isEmailOptedOut(email: string): Promise<boolean> {
  const normalised = normaliseEmail(email)
  if (!normalised) return false
  const admin = getAdminSupabase()
  const { data, error } = await admin
    .from('email_opt_outs')
    .select('email')
    .eq('email', normalised)
    .maybeSingle()
  if (error) {
    console.error('[opt-out] lookup', error)
    return true
  }
  return !!data
}

/** Load the full suppression set (lowercased emails) for batch sends. Throws if it can't be read. */
export async function loadOptedOutEmailSet(): Promise<Set<string>> {
  const admin = getAdminSupabase()
  const emails = new Set<string>()
  const pageSize = 1000
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await admin
      .from('email_opt_outs')
      .select('email')
      .order('email', { ascending: true })
      .range(from, from + pageSize - 1)
    if (error) {
      console.error('[opt-out] load set', error)
      throw new Error('Could not read the suppression list')
    }
    for (const row of (data ?? []) as { email: string }[]) emails.add(normaliseEmail(row.email))
    if ((data?.length ?? 0) < pageSize) break
  }
  return emails
}
