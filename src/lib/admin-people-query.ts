import type { SupabaseClient } from '@supabase/supabase-js'
import { derivePersonState, type AdminPersonRow, type PersonLifecycleState } from '@/lib/admin-metrics'
import {
  matchesPeopleView,
  normaliseTag,
  parsePeopleView,
  PEOPLE_VIEWS,
  type PeopleView,
} from '@/lib/admin-people-views'
import { loadAllAdminPeople } from '@/lib/admin-users-data'
import { loadOptedOutEmailSet } from '@/lib/marketing-unsubscribe'
import { isMissingSchema } from '@/lib/schema-errors'

const VALID_STATES: PersonLifecycleState[] = ['awaiting_confirmation', 'confirmed_no_save', 'activated', 'dormant']

export type PeopleFilters = {
  q: string | null
  state: PersonLifecycleState | null
  marketingOptIn: boolean | null
  view: PeopleView
  tag: string | null
}

export type PeopleViewSummary = { counts: Record<PeopleView, number>; tags: string[] }

export function parsePeopleFilters(params: URLSearchParams): PeopleFilters {
  const state = params.get('state')?.trim() as PersonLifecycleState | undefined
  const optIn = params.get('marketing_opt_in')?.trim()
  return {
    q: params.get('q')?.trim() || null,
    state: state && VALID_STATES.includes(state) ? state : null,
    marketingOptIn:
      optIn === '1' || optIn === 'true' ? true : optIn === '0' || optIn === 'false' ? false : null,
    view: parsePeopleView(params.get('view')?.trim()),
    tag: normaliseTag(params.get('tag')) || null,
  }
}

type Row = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v : null)

function toPerson(row: Row): AdminPersonRow {
  const person: AdminPersonRow = {
    id: String(row.id),
    email: str(row.email),
    email_confirmed_at: str(row.email_confirmed_at),
    created_at: String(row.created_at),
    last_login_at: str(row.last_login_at),
    first_place_added_at: str(row.first_place_added_at),
    first_trip_created_at: str(row.first_trip_created_at),
    last_activity_at: str(row.last_activity_at),
    places_count: Number(row.places_count ?? 0),
    trips_count: Number(row.trips_count ?? 0),
    welcome_email_sent: Boolean(row.welcome_email_sent),
    onboarding_nudge_sent: Boolean(row.onboarding_nudge_sent),
    marketing_opt_in: typeof row.marketing_opt_in === 'boolean' ? row.marketing_opt_in : undefined,
    state:
      (row.state as PersonLifecycleState) ||
      derivePersonState({
        email_confirmed_at: str(row.email_confirmed_at),
        places_count: Number(row.places_count ?? 0),
        last_login_at: str(row.last_login_at),
      }),
  }
  if ('tags' in row) {
    person.full_name = str(row.full_name)
    person.marketing_opt_in = Boolean(row.marketing_opt_in)
    person.marketing_opt_in_at = str(row.marketing_opt_in_at)
    person.marketing_opt_in_source = str(row.marketing_opt_in_source)
    person.email_suppressed = Boolean(row.email_suppressed)
    person.signup_utm_source = str(row.signup_utm_source)
    person.tags = Array.isArray(row.tags) ? row.tags.map(String) : []
  }
  return person
}

function baseArgs(f: PeopleFilters) {
  return { p_q: f.q, p_state: f.state, p_marketing_opt_in: f.marketingOptIn, p_tag: f.tag }
}

async function listView(admin: SupabaseClient, f: PeopleFilters, limit: number, offset: number) {
  const { data, error } = await admin.rpc('list_admin_people_view', {
    ...baseArgs(f),
    p_limit: limit,
    p_offset: offset,
    p_view: f.view === 'all' ? null : f.view,
  })
  if (error) {
    if (isMissingSchema(error)) return null
    throw new Error(`Could not load people: ${error.message}`)
  }
  return (Array.isArray(data) ? data : []) as Row[]
}

async function viewSummary(admin: SupabaseClient, f: PeopleFilters): Promise<PeopleViewSummary | null> {
  const { data, error } = await admin.rpc('count_admin_people_views', baseArgs(f))
  if (error) {
    if (isMissingSchema(error)) return null
    throw new Error(`Could not count people: ${error.message}`)
  }
  const raw = (data ?? {}) as { counts?: Record<string, number>; tags?: string[] }
  const counts = {} as Record<PeopleView, number>
  for (const { id } of PEOPLE_VIEWS) counts[id] = Number(raw.counts?.[id] ?? 0)
  return { counts, tags: Array.isArray(raw.tags) ? raw.tags : [] }
}

/** Read every row of a query, 1000 at a time. Returns null when the table or a column is missing. */
export async function loadAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { code?: string; message: string } | null }>,
  size = 1000
): Promise<T[] | null> {
  const rows: T[] = []
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1)
    if (error) {
      if (isMissingSchema(error)) return null
      throw new Error(error.message)
    }
    rows.push(...((data ?? []) as T[]))
    if ((data?.length ?? 0) < size) return rows
  }
}

const key = (email: string | null | undefined) => email?.trim().toLowerCase() ?? ''

/** Before migration 098: read the older list and apply the new filters here. */
async function loadFallback(admin: SupabaseClient, f: PeopleFilters): Promise<AdminPersonRow[]> {
  const people: AdminPersonRow[] = []
  const args: Record<string, unknown> = { p_q: f.q, p_state: f.state, p_marketing_opt_in: f.marketingOptIn }
  for (let offset = 0; ; offset += 200) {
    let res = await admin.rpc('list_admin_people', { ...args, p_limit: 200, p_offset: offset })
    if (res.error && offset === 0 && 'p_marketing_opt_in' in args) {
      delete args.p_marketing_opt_in
      res = await admin.rpc('list_admin_people', { ...args, p_limit: 200, p_offset: offset })
    }
    if (res.error || !Array.isArray(res.data)) {
      if (offset > 0) throw new Error('Could not load people')
      console.warn('list_admin_people RPC unavailable, falling back:', res.error?.message)
      people.push(...(await loadAllAdminPeople(admin)))
      break
    }
    people.push(...(res.data as Row[]).map(toPerson))
    if (res.data.length < 200) break
  }

  const profilePage = (cols: string) => (from: number, to: number) =>
    admin.from('profiles').select(cols).order('id').range(from, to)
  const profiles =
    (await loadAllRows<Row>(profilePage('id, full_name, marketing_opt_in, marketing_opt_in_at, marketing_opt_in_source, signup_utm_source'))) ??
    (await loadAllRows<Row>(profilePage('id, full_name, marketing_opt_in, signup_utm_source'))) ??
    (await loadAllRows<Row>(profilePage('id, full_name, marketing_opt_in'))) ??
    []
  const tags =
    (await loadAllRows<Row>((from, to) =>
      admin.from('admin_person_tags').select('id, user_id, email, tag').order('id').range(from, to)
    )) ?? []
  const claims =
    (await loadAllRows<Row>((from, to) =>
      admin.from('board_claim_requests').select('id, claimant_email').eq('status', 'approved').order('id').range(from, to)
    )) ?? []
  const suppressed = await loadOptedOutEmailSet()

  const byId = new Map(profiles.map((p) => [String(p.id), p]))
  const tagsByPerson = new Map<string, Set<string>>()
  for (const t of tags) {
    const owner = str(t.user_id) ?? `email:${key(str(t.email))}`
    if (!tagsByPerson.has(owner)) tagsByPerson.set(owner, new Set())
    tagsByPerson.get(owner)!.add(String(t.tag))
  }
  const claimed = new Set(claims.map((c) => key(str(c.claimant_email))))

  return people
    .map((p) => {
      const profile = byId.get(p.id) ?? {}
      const email = key(p.email)
      const own = [...(tagsByPerson.get(p.id) ?? []), ...(tagsByPerson.get(`email:${email}`) ?? [])]
      return {
        ...p,
        marketing_opt_in: p.marketing_opt_in ?? Boolean(profile.marketing_opt_in),
        full_name: str(profile.full_name)?.trim() || null,
        marketing_opt_in_at: str(profile.marketing_opt_in_at),
        marketing_opt_in_source: str(profile.marketing_opt_in_source),
        signup_utm_source: str(profile.signup_utm_source),
        email_suppressed: suppressed.has(email),
        tags: [...new Set(own)].sort(),
        has_approved_claim: Boolean(email) && claimed.has(email),
      }
    })
    .filter((p) => {
      if (f.q && !key(p.email).includes(f.q.toLowerCase())) return false
      if (f.state && p.state !== f.state) return false
      if (f.marketingOptIn !== null && p.marketing_opt_in !== f.marketingOptIn) return false
      if (f.tag && !p.tags.includes(f.tag)) return false
      return true
    })
}

function fallbackSummary(people: AdminPersonRow[]): PeopleViewSummary {
  const counts = {} as Record<PeopleView, number>
  for (const { id } of PEOPLE_VIEWS) counts[id] = people.filter((p) => matchesPeopleView(p, id)).length
  return { counts, tags: [...new Set(people.flatMap((p) => p.tags ?? []))].sort() }
}

export async function loadPeoplePage(
  admin: SupabaseClient,
  filters: PeopleFilters,
  limit: number,
  offset: number,
  withSummary = false
): Promise<{ users: AdminPersonRow[]; total: number; schemaReady: boolean; summary?: PeopleViewSummary }> {
  const rows = await listView(admin, filters, limit, offset)
  if (rows) {
    const summary = withSummary || (rows.length === 0 && offset > 0) ? await viewSummary(admin, filters) : null
    const total = rows.length ? Number(rows[0].total_count ?? rows.length) : summary?.counts[filters.view] ?? 0
    return { users: rows.map(toPerson), total, schemaReady: true, ...(summary ? { summary } : {}) }
  }
  const base = await loadFallback(admin, filters)
  const matching = base.filter((p) => matchesPeopleView(p, filters.view))
  return {
    users: matching.slice(offset, offset + limit),
    total: matching.length,
    schemaReady: false,
    ...(withSummary ? { summary: fallbackSummary(base) } : {}),
  }
}

/** Every person matching the filters, for export. */
export async function loadAllPeople(admin: SupabaseClient, filters: PeopleFilters): Promise<AdminPersonRow[]> {
  const all = new Map<string, AdminPersonRow>()
  const size = 1000
  for (let offset = 0; ; offset += size) {
    const rows = await listView(admin, filters, size, offset)
    if (!rows) {
      if (offset > 0) throw new Error('Could not load people')
      return (await loadFallback(admin, filters)).filter((p) => matchesPeopleView(p, filters.view))
    }
    for (const row of rows) all.set(String(row.id), toPerson(row))
    if (rows.length < size || offset + size >= Number(rows[0]?.total_count ?? 0)) break
  }
  return [...all.values()]
}
