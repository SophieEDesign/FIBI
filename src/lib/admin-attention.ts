import type { SupabaseClient } from '@supabase/supabase-js'
import { getEmailFooterAddress } from '@/lib/site-settings'
import { checkFooterAddress } from '@/lib/email-footer-address'
import { ukToday } from '@/lib/admin-people-views'

export type AdminAttention = {
  claims: number
  submissions: number
  pendingBoards: number
  reports: number
  duplicates: number
  mailingListSubscribers: number
  marketingOptIns: number
  suppressed: number
  campaignsWaiting: number
  consentUnrecorded: number
  followUpsDue: number
  footerAddressUsable: boolean
}

export type SignupSource = { source: string; count: number }

const head = { count: 'exact' as const, head: true }

async function count(query: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  const { count: total, error } = await query
  return error ? 0 : total ?? 0
}

export async function loadAdminAttention(admin: SupabaseClient): Promise<AdminAttention> {
  const [
    claims,
    submissions,
    pendingBoards,
    reports,
    duplicates,
    mailingListSubscribers,
    marketingOptIns,
    suppressed,
    campaignsWaiting,
    footer,
    consentUnrecorded,
    followUpsDue,
  ] = await Promise.all([
    count(admin.from('board_claim_requests').select('id', head).eq('status', 'pending')),
    count(admin.from('experience_submissions').select('id', head).in('status', ['pending', 'needs_changes'])),
    count(
      admin
        .from('itineraries')
        .select('id', head)
        .not('published_at', 'is', null)
        .eq('directory_status', 'pending_review')
    ),
    count(admin.from('experience_reports').select('id', head).eq('status', 'open')),
    count(admin.from('experience_match_candidates').select('id', head).eq('status', 'pending')),
    count(admin.from('mailing_list_subscribers').select('id', head).eq('status', 'subscribed')),
    count(admin.from('profiles').select('id', head).eq('marketing_opt_in', true)),
    count(admin.from('email_opt_outs').select('email', head)),
    count(
      admin
        .from('email_campaigns')
        .select('id', head)
        .or('status.eq.scheduled,and(sent_count.gt.0,status.in.(draft,failed,sending))')
    ),
    getEmailFooterAddress(),
    count(admin.from('profiles').select('id', head).eq('marketing_opt_in', true).is('marketing_opt_in_at', null)),
    count(
      admin
        .from('admin_creator_tracker')
        .select('id', head)
        .lte('next_follow_up_on', ukToday())
        .not('status', 'in', '(posted,declined)')
    ),
  ])

  return {
    claims,
    submissions,
    pendingBoards,
    reports,
    duplicates,
    mailingListSubscribers,
    marketingOptIns,
    suppressed,
    campaignsWaiting,
    consentUnrecorded,
    followUpsDue,
    footerAddressUsable: checkFooterAddress(footer).ok,
  }
}

/** Null when the signup_utm_source column isn't in the database yet. */
export async function loadSignupSources(admin: SupabaseClient, since: string): Promise<SignupSource[] | null> {
  const { data, error } = await admin
    .from('profiles')
    .select('signup_utm_source')
    .not('signup_utm_source', 'is', null)
    .gte('created_at', since)
    .limit(1000)
  if (error) return null
  const totals = new Map<string, number>()
  for (const row of (data ?? []) as { signup_utm_source: string | null }[]) {
    const source = row.signup_utm_source?.trim().toLowerCase()
    if (source) totals.set(source, (totals.get(source) ?? 0) + 1)
  }
  return [...totals.entries()]
    .map(([source, total]) => ({ source, count: total }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
}

export async function loadAffiliateClicks(admin: SupabaseClient, since7d: string, since30d: string) {
  const [last7, last30] = await Promise.all([
    count(admin.from('affiliate_link_clicks').select('id', head).gte('created_at', since7d)),
    count(admin.from('affiliate_link_clicks').select('id', head).gte('created_at', since30d)),
  ])
  return { last7, last30 }
}
