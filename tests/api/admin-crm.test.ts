import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { createFakeSupabase } from '../mocks/fake-supabase'

let db: ReturnType<typeof createFakeSupabase>
let session: string | null = null
const getAdminSupabase = vi.fn(() => db.client)

vi.mock('@/lib/auth', () => ({
  requireUser: async () => {
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const user = db.users.find((u) => u.id === session)
    return { user, userId: session, supabase: db.client }
  },
}))
vi.mock('@/lib/admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin')>()),
  getAdminSupabase: () => getAdminSupabase(),
}))

import * as people from '@/app/api/admin/users/route'
import * as peopleExport from '@/app/api/admin/users/export/route'
import * as contactsExport from '@/app/api/admin/emails/contacts/export/route'
import * as tags from '@/app/api/admin/people/[id]/tags/route'
import * as notes from '@/app/api/admin/people/[id]/notes/route'
import * as outreach from '@/app/api/admin/people/[id]/outreach/route'
import * as consent from '@/app/api/admin/people/[id]/consent/route'
import * as emailTags from '@/app/api/admin/people/by-email/tags/route'
import * as emailNotes from '@/app/api/admin/people/by-email/notes/route'
import * as creators from '@/app/api/admin/creators/route'
import * as creator from '@/app/api/admin/creators/[id]/route'
import * as creatorOutreach from '@/app/api/admin/creators/[id]/outreach/route'
import * as preferences from '@/app/api/email-preferences/route'

const ADMIN = '11111111-1111-4111-8111-111111111111'
const USER = '22222222-2222-4222-8222-222222222222'
const OTHER = '33333333-3333-4333-8333-333333333333'
const CLAIM = '44444444-4444-4444-8444-444444444444'

const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
function req(method: string, query = '', body?: unknown) {
  return new NextRequest(`https://www.fibi.world/api${query}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}
type Handler = (r: NextRequest, c: ReturnType<typeof ctx>) => Promise<Response>
const call = (h: unknown, method: string, opts: { id?: string; q?: string; body?: unknown } = {}) =>
  (h as Handler)(req(method, opts.q, opts.body), ctx(opts.id ?? USER))

function personRow(id: string, email: string, extra: Record<string, unknown> = {}) {
  return { id, email, created_at: '2026-01-01T00:00:00Z', state: 'dormant', places_count: 1, trips_count: 0, ...extra }
}

const profile = () => db.table('profiles').find((p) => p.id === USER)!

beforeEach(() => {
  session = ADMIN
  getAdminSupabase.mockClear()
  db = createFakeSupabase(
    {
      profiles: [
        { id: ADMIN, role: 'admin', marketing_opt_in: false },
        { id: USER, role: 'user', full_name: '=HYPERLINK("x")', marketing_opt_in: true, marketing_opt_in_at: null },
        { id: OTHER, role: 'user', marketing_opt_in: false },
      ],
      email_opt_outs: [],
      site_settings: [],
      board_claim_requests: [
        { id: CLAIM, itinerary_id: OTHER, claimant_name: 'Mia', claimant_email: 'mia@x.co', status: 'pending', created_at: '2026-01-01' },
      ],
    },
    [
      { id: ADMIN, email: 'admin@x.co' },
      { id: USER, email: 'Ann@x.co' },
      { id: OTHER, email: 'bob@x.co' },
    ]
  )
  db.rpcs.list_admin_people = () => [
    personRow(USER, 'ann@x.co', { marketing_opt_in: true }),
    personRow(OTHER, 'bob@x.co', { marketing_opt_in: false, state: 'awaiting_confirmation' }),
  ]
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('admin CRM access', () => {
  const routes: Record<string, Record<string, unknown>> = {
    peopleExport, contactsExport, tags, notes, outreach, consent, emailTags, emailNotes, creators, creator, creatorOutreach,
  }
  for (const [name, mod] of Object.entries(routes)) {
    it(`requires an admin for every ${name} method`, async () => {
      const methods = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].filter((m) => typeof mod[m] === 'function')
      expect(methods.length).toBeGreaterThan(0)
      for (const method of methods) {
        session = null
        expect((await call(mod[method], method)).status).toBe(401)
        session = USER
        expect((await call(mod[method], method)).status).toBe(403)
      }
      expect(getAdminSupabase).not.toHaveBeenCalled()
    })
  }
})

describe('People list and export', () => {
  it('passes view and tag filters to the people view function', async () => {
    const list = vi.fn(() => [personRow(USER, 'ann@x.co', { tags: ['press'], marketing_opt_in: true, total_count: 7 })])
    db.rpcs.list_admin_people_view = list
    db.rpcs.count_admin_people_views = () => ({ counts: { all: 9, opted_in: 7 }, tags: ['press'] })
    const res = await people.GET(req('GET', '?view=opted_in&tag=Press&q=ann&state=dormant&marketing_opt_in=1&include_views=1'))
    const body = await res.json()
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ p_view: 'opted_in', p_tag: 'press', p_q: 'ann', p_state: 'dormant', p_marketing_opt_in: true })
    )
    expect(body).toMatchObject({ total: 7, schema_ready: true, tags: ['press'] })
    expect(body.view_counts).toMatchObject({ all: 9, opted_in: 7, creators: 0 })
    expect(body.users[0].tags).toEqual(['press'])
  })

  it('filters in the app before the views migration', async () => {
    db.table('admin_person_tags').push({ id: CLAIM, user_id: null, email: 'ann@x.co', tag: 'creator' })
    const res = await people.GET(req('GET', '?view=creators&tag=creator&include_views=1'))
    const body = await res.json()
    expect(body.schema_ready).toBe(false)
    expect(body.users.map((u: { id: string }) => u.id)).toEqual([USER])
    expect(body.view_counts.consent_unrecorded).toBe(1)

    const unconfirmed = await (await people.GET(req('GET', '?view=unconfirmed'))).json()
    expect(unconfirmed.users.map((u: { id: string }) => u.id)).toEqual([OTHER])
  })

  it('exports every matching person and escapes formulas', async () => {
    const res = await peopleExport.GET(req('GET', '?view=consent_unrecorded'))
    expect(res.headers.get('content-type')).toContain('text/csv')
    expect(res.headers.get('content-disposition')).toContain('attachment')
    const csv = await res.text()
    expect(csv).toContain('ann@x.co')
    expect(csv).not.toContain('bob@x.co')
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(db.table('admin_audit_logs')[0].action).toBe('people.export')
  })

  it('pages through large exports', async () => {
    const rows = Array.from({ length: 1001 }, (_, i) => personRow(`p${i}`, `p${i}@x.co`, { tags: [], total_count: 1001 }))
    db.rpcs.list_admin_people_view = ({ p_offset, p_limit }) => rows.slice(p_offset, p_offset + p_limit)
    const csv = await (await contactsExport.GET(req('GET', '?tab=accounts'))).text()
    expect(csv).toContain('p1000@x.co')
  })

  it('exports mailing-list contacts by status', async () => {
    db.table('mailing_list_subscribers').push(
      { id: '1', email: 'in@x.co', status: 'subscribed', source: 'footer', created_at: '2026-01-01' },
      { id: '2', email: 'wait@x.co', status: 'pending', source: 'footer', created_at: '2026-01-02' }
    )
    const csv = await (await contactsExport.GET(req('GET', '?tab=website&status=pending'))).text()
    expect(csv).toContain('wait@x.co')
    expect(csv).not.toContain('in@x.co')
  })
})

describe('tags, notes and outreach', () => {
  it('adds, lists and removes tags', async () => {
    const added = await call(tags.POST, 'POST', { body: { tag: 'Beta Tester' } })
    expect(added.status).toBe(201)
    const { tag } = await added.json()
    expect(tag.tag).toBe('beta-tester')
    expect(db.table('admin_person_tags')[0]).toMatchObject({ user_id: USER, created_by: ADMIN })
    expect((await call(tags.POST, 'POST', { body: { tag: 'beta-tester' } })).status).toBe(200)
    expect((await (await call(tags.GET, 'GET')).json()).tags).toHaveLength(1)
    expect((await call(tags.DELETE, 'DELETE', { id: OTHER, q: `?id=${tag.id}` })).status).toBe(404)
    expect((await call(tags.DELETE, 'DELETE', { q: `?id=${tag.id}` })).status).toBe(200)
    expect(db.table('admin_person_tags')).toHaveLength(0)
  })

  it('manages notes and keeps them to their person', async () => {
    const { note } = await (await call(notes.POST, 'POST', { body: { note: 'Met at the fair' } })).json()
    expect((await call(notes.PATCH, 'PATCH', { body: { id: note.id, note: 'Updated' } })).status).toBe(200)
    expect((await (await call(notes.GET, 'GET')).json()).notes[0].note).toBe('Updated')
    expect((await call(notes.PATCH, 'PATCH', { id: OTHER, body: { id: note.id, note: 'x' } })).status).toBe(404)
    expect((await call(notes.DELETE, 'DELETE', { body: { id: note.id } })).status).toBe(200)
  })

  it('shows email-keyed records on the matching account', async () => {
    const q = '?email=ANN@x.co'
    expect((await call(emailTags.POST, 'POST', { q, body: { tag: 'press' } })).status).toBe(201)
    expect((await call(emailNotes.POST, 'POST', { q, body: { note: 'Hello' } })).status).toBe(201)
    expect(db.table('admin_person_tags')[0]).toMatchObject({ user_id: null, email: 'ann@x.co' })
    expect((await (await call(tags.GET, 'GET')).json()).tags[0].tag).toBe('press')
    expect((await (await call(notes.GET, 'GET')).json()).notes[0].note).toBe('Hello')
    expect((await call(emailTags.GET, 'GET', { q: '?email=nope' })).status).toBe(400)
  })

  it('logs outreach', async () => {
    expect((await call(outreach.POST, 'POST', { body: { channel: 'pigeon', direction: 'outbound', summary: 'x' } })).status).toBe(400)
    const body = { channel: 'call', direction: 'outbound', summary: 'Chatted about Lisbon' }
    expect((await call(outreach.POST, 'POST', { body })).status).toBe(201)
    expect((await (await call(outreach.GET, 'GET')).json()).entries[0].summary).toBe('Chatted about Lisbon')
  })

  it('explains when migrations are missing', async () => {
    db.missingColumns.add('admin_person_tags.tag')
    const res = await call(tags.GET, 'GET')
    expect(res.status).toBe(503)
    expect((await res.json()).schema_missing).toBe(true)
  })
})

describe('consent records', () => {
  const record = (note = 'Agreed by email on 2 May') => call(consent.POST, 'POST', { body: { note } })

  it('records consent for one opted-in person with an audit note', async () => {
    expect((await record('short')).status).toBe(400)
    expect((await record()).status).toBe(200)
    expect(profile().marketing_opt_in_source).toBe('admin_recorded')
    expect(profile().marketing_opt_in_at).toBeTruthy()
    expect(db.table('admin_audit_logs')[0]).toMatchObject({ action: 'marketing.consent_recorded', target_id: USER })
    expect((await record()).status).toBe(400)
  })

  it('never opts someone in or clears suppression', async () => {
    db.table('email_opt_outs').push({ email: 'ann@x.co', source: 'unsubscribe' })
    expect((await record()).status).toBe(400)
    expect(db.table('email_opt_outs')).toHaveLength(1)
    db.tables.email_opt_outs = []
    profile().marketing_opt_in = false
    expect((await record()).status).toBe(400)
    expect(profile().marketing_opt_in).toBe(false)
  })

  it('does not record consent if the audit note cannot be saved', async () => {
    db.failingInserts.add('admin_audit_logs')
    expect((await record()).status).toBe(500)
    expect(profile().marketing_opt_in_at).toBeNull()
  })

  it('only asks for re-permission when the setting is on', async () => {
    session = USER
    const needed = async () => (await (await preferences.GET(req('GET'))).json()).repermission_needed
    expect(await needed()).toBe(false)
    db.table('site_settings').push({ key: 'marketing_repermission_banner', value: 'true' })
    expect(await needed()).toBe(true)
    db.table('email_opt_outs').push({ email: 'ann@x.co', source: 'unsubscribe' })
    expect(await needed()).toBe(false)
    const stale = await preferences.PATCH(req('PATCH', '', { marketing_opt_in: true, source: 'prompt', repermission: true }))
    expect(stale.status).toBe(409)
    expect(db.table('email_opt_outs')).toHaveLength(1)
  })

  it('stores allowed opt-in sources only', async () => {
    session = USER
    await preferences.PATCH(req('PATCH', '', { marketing_opt_in: true, source: 'prompt' }))
    expect(profile().marketing_opt_in_source).toBe('prompt')
    await preferences.PATCH(req('PATCH', '', { marketing_opt_in: true, source: 'admin_recorded' }))
    expect(profile().marketing_opt_in_source).toBe('preferences')
  })
})

describe('creator tracker', () => {
  it('adds, updates and lists creators', async () => {
    const before = await (await creators.GET(req('GET'))).json()
    expect(before.suggestions[0].id).toBe(CLAIM)

    const res = await creators.POST(req('POST', '', { name: 'Mia', handle: '@mia', email: 'Ann@x.co', next_follow_up_on: '2020-01-01' }))
    expect(res.status).toBe(201)
    const entry = (await res.json()).creator
    expect(entry).toMatchObject({ handle: 'mia', email: 'ann@x.co', user_id: USER })

    expect((await call(creator.PATCH, 'PATCH', { id: entry.id, body: { status: 'contacted' } })).status).toBe(200)
    expect((await call(creator.PATCH, 'PATCH', { id: entry.id, body: { next_follow_up_on: '2026-02-31' } })).status).toBe(400)
    const body = { channel: 'dm_instagram', direction: 'outbound', summary: 'Sent a hello' }
    expect((await call(creatorOutreach.POST, 'POST', { id: entry.id, body })).status).toBe(201)
    expect((await (await call(creator.GET, 'GET', { id: entry.id })).json()).outreach).toHaveLength(1)

    const due = await (await creators.GET(req('GET', '?due=1'))).json()
    expect(due.creators[0]).toMatchObject({ status: 'contacted' })
    expect(due.creators[0].last_outreach_at).toBeTruthy()

    expect((await call(creator.DELETE, 'DELETE', { id: entry.id })).status).toBe(200)
    expect(db.table('admin_outreach_log')[0]).toMatchObject({ creator_id: null, user_id: USER })
  })

  it('logs outreach for a creator known only by handle', async () => {
    const entry = (await (await creators.POST(req('POST', '', { name: 'Jo', handle: 'jo' }))).json()).creator
    const body = { channel: 'dm_tiktok', direction: 'inbound', summary: 'Replied' }
    expect((await call(creatorOutreach.POST, 'POST', { id: entry.id, body })).status).toBe(201)
    expect(db.table('admin_outreach_log')[0].creator_id).toBe(entry.id)
    expect((await (await call(creatorOutreach.GET, 'GET', { id: entry.id })).json()).entries).toHaveLength(1)
  })
})
