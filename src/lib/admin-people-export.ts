import type { SupabaseClient } from '@supabase/supabase-js'
import { PERSON_STATE_LABELS, type AdminPersonRow } from '@/lib/admin-metrics'
import { loadAllRows } from '@/lib/admin-people-query'
import { toCsv } from '@/lib/csv'
import { loadOptedOutEmailSet } from '@/lib/marketing-unsubscribe'

export const PEOPLE_CSV_HEADERS = [
  'email',
  'name',
  'state',
  'signed up',
  'places',
  'trips',
  'last seen',
  'opted in',
  'consent recorded',
  'suppressed',
  'signup source',
  'tags',
]

const yesNo = (value: unknown) => (value ? 'yes' : 'no')
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '')

export function peopleCsv(people: AdminPersonRow[]): string {
  return toCsv(
    PEOPLE_CSV_HEADERS,
    people.map((p) => [
      p.email ?? '',
      p.full_name ?? '',
      PERSON_STATE_LABELS[p.state] ?? p.state,
      day(p.created_at),
      p.places_count,
      p.trips_count ?? 0,
      day(p.last_login_at || p.last_activity_at),
      yesNo(p.marketing_opt_in),
      yesNo(p.marketing_opt_in && p.marketing_opt_in_at),
      yesNo(p.email_suppressed),
      p.signup_utm_source ?? '',
      (p.tags ?? []).join('; '),
    ])
  )
}

type Subscriber = {
  id: string
  email: string
  source: string
  status: string
  created_at: string
  confirmed_at?: string | null
}

export async function mailingListCsv(admin: SupabaseClient, status: string): Promise<string> {
  const load = (cols: string) =>
    loadAllRows<Subscriber>((from, to) => {
      const base = admin.from('mailing_list_subscribers').select(cols)
      const filtered = ['subscribed', 'pending', 'unsubscribed'].includes(status) ? base.eq('status', status) : base
      return filtered.order('created_at', { ascending: false }).order('id').range(from, to)
    })
  const subscribers =
    (await load('id, email, source, status, created_at, confirmed_at')) ??
    (await load('id, email, source, status, created_at')) ??
    []
  const suppressed = await loadOptedOutEmailSet()
  const tags =
    (await loadAllRows<{ email: string; tag: string }>((from, to) =>
      admin.from('admin_person_tags').select('id, email, tag').not('email', 'is', null).order('id').range(from, to)
    )) ?? []
  const tagsByEmail = new Map<string, string[]>()
  for (const t of tags) tagsByEmail.set(t.email, [...(tagsByEmail.get(t.email) ?? []), t.tag])

  return toCsv(
    PEOPLE_CSV_HEADERS,
    subscribers.map((s) => {
      const email = s.email.trim().toLowerCase()
      const subscribed = s.status === 'subscribed'
      return [
        email,
        '',
        s.status,
        day(s.created_at),
        '',
        '',
        '',
        yesNo(subscribed),
        yesNo(subscribed && s.confirmed_at),
        yesNo(suppressed.has(email)),
        s.source ?? '',
        [...new Set(tagsByEmail.get(email) ?? [])].sort().join('; '),
      ]
    })
  )
}
