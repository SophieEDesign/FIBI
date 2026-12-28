import type { AutomationConditions } from '@/lib/email-automations'
import { PERSON_STATE_LABELS, type PersonLifecycleState } from '@/lib/admin-metrics'
import { peopleViewLabel, type PeopleView } from '@/lib/admin-people-views'
import type { CampaignAudience } from '@/lib/campaign-options'

export type SegmentCampaign =
  | { ok: true; name: string; filters: AutomationConditions & { audience: CampaignAudience } }
  | { ok: false; reason: string }

const STATE_FILTERS: Partial<Record<PersonLifecycleState, AutomationConditions>> = {
  awaiting_confirmation: { confirmed: false },
  confirmed_no_save: { confirmed: true, places_count_lt: 1 },
  dormant: { confirmed: true, places_count_gt: 0, last_login_days_gt: 30 },
}

const VIEW_STATE: Partial<Record<PeopleView, PersonLifecycleState>> = {
  unconfirmed: 'awaiting_confirmation',
  confirmed_no_save: 'confirmed_no_save',
  dormant: 'dormant',
}

const VIEW_BLOCKED: Partial<Record<PeopleView, string>> = {
  active_7d: "Campaigns can't filter to recent activity yet.",
  power_users: "Campaigns can't filter to power users yet.",
  creators: "Campaigns can't filter to creators yet.",
  not_opted_in: 'Campaigns only go to people who opted in.',
  consent_unrecorded: 'Review consent before emailing this group.',
}

/** Turns the current People or Contacts filters into draft campaign filters, where they fit. */
export function segmentCampaignFor(input: {
  view?: PeopleView
  state?: PersonLifecycleState | '' | null
  tag?: string | null
  q?: string | null
  marketingOptIn?: boolean | null
}): SegmentCampaign {
  const view = input.view ?? 'all'
  const state = input.state || null
  if (input.q?.trim()) return { ok: false, reason: 'Clear the search to make a campaign.' }
  if (input.tag) return { ok: false, reason: "Campaigns can't filter by tag." }
  if (input.marketingOptIn === false) return { ok: false, reason: 'Campaigns only go to people who opted in.' }
  const blocked = VIEW_BLOCKED[view]
  if (blocked) return { ok: false, reason: blocked }
  const viewState = VIEW_STATE[view]
  if (viewState && state && viewState !== state) return { ok: false, reason: 'Nobody matches these filters.' }
  const target = viewState ?? state
  const conditions = target ? STATE_FILTERS[target] : {}
  if (!conditions) return { ok: false, reason: "Campaigns can't match this view yet." }
  const label = view !== 'all' ? peopleViewLabel(view) : state ? PERSON_STATE_LABELS[state] : 'Everyone opted in'
  return { ok: true, name: `${label} email`, filters: { ...conditions, audience: 'accounts' } }
}

export function mailingListCampaignFor(status: string): SegmentCampaign {
  if (status !== 'subscribed' && status !== 'all') {
    return { ok: false, reason: 'Campaigns only go to subscribed contacts.' }
  }
  return { ok: true, name: 'Mailing list email', filters: { audience: 'mailing_list' } }
}
