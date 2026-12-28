/** People quick views and CRM options. Safe in the browser. */

import type { AdminPersonRow } from '@/lib/admin-metrics'

export const PEOPLE_VIEWS = [
  { id: 'all', label: 'All' },
  { id: 'unconfirmed', label: 'Unconfirmed' },
  { id: 'confirmed_no_save', label: 'Confirmed no saves' },
  { id: 'active_7d', label: 'Active last 7 days' },
  { id: 'power_users', label: 'Power users' },
  { id: 'dormant', label: 'Dormant' },
  { id: 'creators', label: 'Creators' },
  { id: 'opted_in', label: 'Opted in' },
  { id: 'not_opted_in', label: 'Not opted in' },
  { id: 'consent_unrecorded', label: 'Opted in, consent not recorded' },
] as const

export type PeopleView = (typeof PEOPLE_VIEWS)[number]['id']

export function parsePeopleView(value: string | null | undefined): PeopleView {
  return PEOPLE_VIEWS.find((v) => v.id === value)?.id ?? 'all'
}

export function peopleViewLabel(view: PeopleView): string {
  return PEOPLE_VIEWS.find((v) => v.id === view)?.label ?? 'All'
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/** Mirrors admin_people_base in migration 098. */
export function matchesPeopleView(person: AdminPersonRow, view: PeopleView, now = Date.now()): boolean {
  switch (view) {
    case 'all':
      return true
    case 'unconfirmed':
      return person.state === 'awaiting_confirmation'
    case 'confirmed_no_save':
      return person.state === 'confirmed_no_save'
    case 'active_7d': {
      const last = Math.max(
        Date.parse(person.last_login_at ?? '') || 0,
        Date.parse(person.last_activity_at ?? '') || 0
      )
      return last > 0 && last >= now - WEEK_MS
    }
    case 'power_users':
      return person.places_count >= 10 || (person.trips_count ?? 0) >= 3
    case 'dormant':
      return person.state === 'dormant'
    case 'creators':
      return Boolean(person.has_approved_claim) || (person.tags ?? []).includes('creator')
    case 'opted_in':
      return person.marketing_opt_in === true
    case 'not_opted_in':
      return person.marketing_opt_in !== true
    case 'consent_unrecorded':
      return person.marketing_opt_in === true && !person.marketing_opt_in_at
  }
}

export const SUGGESTED_TAGS = ['beta-tester', 'creator', 'partner', 'press']

/** Lowercase, trimmed, spaces turned into hyphens. Empty when unusable. */
export function normaliseTag(value: unknown): string {
  if (typeof value !== 'string') return ''
  const tag = value.trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/^-+|-+$/g, '')
  return tag.length <= 40 && /^[\p{L}\p{N}][\p{L}\p{N}.-]*$/u.test(tag) ? tag : ''
}

export const CONSENT_SOURCE_LABELS: Record<string, string> = {
  signup: 'Sign-up',
  prompt: 'In-app prompt',
  preferences: 'Email preferences',
  admin_recorded: 'Recorded by an admin',
}

export const OUTREACH_CHANNELS = {
  dm_instagram: 'Instagram DM',
  dm_tiktok: 'TikTok DM',
  email: 'Email',
  call: 'Call',
  in_person: 'In person',
  other: 'Other',
} as const

export const OUTREACH_DIRECTIONS = { outbound: 'We reached out', inbound: 'They got in touch' } as const

export type OutreachChannel = keyof typeof OUTREACH_CHANNELS
export type OutreachDirection = keyof typeof OUTREACH_DIRECTIONS

export const CREATOR_STATUSES = {
  prospect: 'Prospect',
  contacted: 'Contacted',
  replied: 'Replied',
  board_live: 'Board live',
  posted: 'Posted',
  declined: 'Declined',
} as const

export const CREATOR_PLATFORMS = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  blog: 'Blog',
  other: 'Other',
} as const

export const CREATOR_KINDS = { creator: 'Creator', beta: 'Beta' } as const

export type CreatorStatus = keyof typeof CREATOR_STATUSES
export type CreatorPlatform = keyof typeof CREATOR_PLATFORMS
export type CreatorKind = keyof typeof CREATOR_KINDS

export const FOLLOW_UP_DONE: CreatorStatus[] = ['posted', 'declined']

export function hasOption<T extends Record<string, string>>(options: T, value: unknown): value is keyof T & string {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(options, value)
}

/** Today's date in the UK, as YYYY-MM-DD. */
export function ukToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function isFollowUpDue(entry: { next_follow_up_on: string | null; status: string }, today = ukToday()) {
  return (
    Boolean(entry.next_follow_up_on) &&
    entry.next_follow_up_on! <= today &&
    !FOLLOW_UP_DONE.includes(entry.status as CreatorStatus)
  )
}
