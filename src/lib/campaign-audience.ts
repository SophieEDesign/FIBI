import type { SupabaseClient } from '@supabase/supabase-js'
import type { CampaignAudience } from '@/lib/campaign-options'
import {
  evaluateUserConditions,
  fetchUsersWithStats,
  isEligibleForMarketing,
  type AutomationConditions,
} from '@/lib/email-automations'
import { isGuestEmailSchemaReady } from '@/lib/mailing-list'
import { loadOptedOutEmailSet } from '@/lib/marketing-unsubscribe'

export type CampaignRecipient =
  | { kind: 'account'; userId: string; email: string; fullName: string | null }
  | { kind: 'guest'; userId: null; email: string; fullName: null; unsubscribeToken: string }

type SubscriberRow = { email: string; status: string; unsubscribe_token: string }

export const GUEST_SCHEMA_MISSING =
  'Mailing list sends need migration 092 to be applied to the database first.'

function normalise(email: string): string {
  return email.trim().toLowerCase()
}

async function loadSubscribers(admin: SupabaseClient): Promise<SubscriberRow[]> {
  const rows: SubscriberRow[] = []
  const pageSize = 1000
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await admin
      .from('mailing_list_subscribers')
      .select('email, status, unsubscribe_token')
      .eq('status', 'subscribed')
      .order('email', { ascending: true })
      .range(from, from + pageSize - 1)
    if (error) throw new Error(`Failed to load mailing list: ${error.message}`)
    rows.push(...((data ?? []) as SubscriberRow[]))
    if ((data?.length ?? 0) < pageSize) break
  }
  return rows
}

/** Everyone a campaign may go to. Only opted-in people who are not suppressed. */
export async function resolveCampaignRecipients(
  admin: SupabaseClient,
  audience: CampaignAudience,
  conditions: AutomationConditions | null | undefined
): Promise<CampaignRecipient[]> {
  if (audience !== 'accounts' && !(await isGuestEmailSchemaReady(admin))) {
    throw new Error(GUEST_SCHEMA_MISSING)
  }

  const optedOut = await loadOptedOutEmailSet()
  const recipients: CampaignRecipient[] = []
  const seen = new Set<string>()

  if (audience !== 'mailing_list') {
    const users = await fetchUsersWithStats(admin)
    for (const user of users) {
      if (!user.email || !isEligibleForMarketing(user, optedOut)) continue
      const key = normalise(user.email)
      if (seen.has(key)) continue
      // Claim the address even when filters leave this account out.
      seen.add(key)
      if (!evaluateUserConditions(user, conditions ?? {})) continue
      recipients.push({ kind: 'account', userId: user.id, email: user.email, fullName: user.full_name })
    }
  }

  if (audience !== 'accounts') {
    for (const row of await loadSubscribers(admin)) {
      if (row.status !== 'subscribed' || !row.email || !row.unsubscribe_token) continue
      const key = normalise(row.email)
      if (seen.has(key) || optedOut.has(key)) continue
      seen.add(key)
      recipients.push({
        kind: 'guest',
        userId: null,
        email: key,
        fullName: null,
        unsubscribeToken: row.unsubscribe_token,
      })
    }
  }

  return recipients
}
