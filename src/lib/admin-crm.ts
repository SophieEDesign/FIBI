import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getAdminSupabase } from '@/lib/admin'
import {
  hasOption,
  normaliseTag,
  OUTREACH_CHANNELS,
  OUTREACH_DIRECTIONS,
} from '@/lib/admin-people-views'
import { isMissingSchema, MIGRATIONS_NEEDED } from '@/lib/schema-errors'
import { UUID_REGEX } from '@/lib/utils'

export type CrmPerson = { userId: string | null; email: string | null; creatorId?: string | null }
type DbError = { code?: string; message: string }

export const TAG_COLUMNS = 'id, tag, created_at'
export const NOTE_COLUMNS = 'id, note, created_at, updated_at'
export const OUTREACH_COLUMNS = 'id, channel, direction, summary, happened_at, created_at'

export function normaliseEmailInput(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null
}

export function dbErrorResponse(error: DbError, context: string) {
  if (isMissingSchema(error)) {
    return NextResponse.json({ error: MIGRATIONS_NEEDED, schema_missing: true }, { status: 503 })
  }
  console.error(`${context}:`, error)
  return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
}

export const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 })
export const notFound = (error = 'Not found') => NextResponse.json({ error }, { status: 404 })

export async function readBody(request: NextRequest): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null)
  return body && typeof body === 'object' && !Array.isArray(body) ? body : {}
}

export function ownerColumns(person: CrmPerson) {
  return person.userId ? { user_id: person.userId, email: null } : { user_id: null, email: person.email }
}

type Keyed = { id: string; user_id: string | null; email: string | null; creator_id?: string | null }

/** Rows for this person: their own account rows, rows saved against their address, and their tracker entry's rows. */
export async function loadPersonRows<T extends Keyed>(
  admin: SupabaseClient,
  table: string,
  columns: string,
  person: CrmPerson,
  orderBy: string
): Promise<{ rows: Omit<T, 'user_id' | 'email' | 'creator_id'>[]; error: DbError | null }> {
  const keys = table === 'admin_outreach_log' ? 'user_id, email, creator_id' : 'user_id, email'
  const base = () =>
    admin.from(table).select(`${columns}, ${keys}`).order(orderBy, { ascending: false }).limit(500)
  const queries = []
  if (person.userId) queries.push(base().eq('user_id', person.userId))
  if (person.email) queries.push(base().eq('email', person.email))
  if (person.creatorId && table === 'admin_outreach_log') queries.push(base().eq('creator_id', person.creatorId))
  const found = new Map<string, T>()
  for (const { data, error } of await Promise.all(queries)) {
    if (error) return { rows: [], error }
    for (const row of (data ?? []) as unknown as T[]) {
      // Another account's row never shows up here just because it shares an address.
      if (
        row.user_id &&
        person.userId &&
        row.user_id !== person.userId &&
        !(person.creatorId && row.creator_id === person.creatorId)
      ) {
        continue
      }
      found.set(row.id, row)
    }
  }
  const rows = [...found.values()]
    .sort((a, b) => String((b as Record<string, unknown>)[orderBy]).localeCompare(String((a as Record<string, unknown>)[orderBy])))
    .map((row) => {
      const rest: Record<string, unknown> = { ...row }
      delete rest.user_id
      delete rest.email
      delete rest.creator_id
      return rest as unknown as Omit<T, 'user_id' | 'email' | 'creator_id'>
    })
  return { rows, error: null }
}

async function ownsRow(admin: SupabaseClient, table: string, id: unknown, person: CrmPerson) {
  if (typeof id !== 'string' || !UUID_REGEX.test(id)) return false
  const { data } = await admin.from(table).select('id, user_id, email').eq('id', id).maybeSingle()
  if (!data) return false
  if (data.user_id) return person.userId ? data.user_id === person.userId : Boolean(person.email && data.email === person.email)
  return Boolean(person.email && data.email === person.email)
}

export async function accountPerson(admin: SupabaseClient, id: string): Promise<CrmPerson | null> {
  if (!UUID_REGEX.test(id)) return null
  const { data } = await admin.auth.admin.getUserById(id)
  if (!data?.user) return null
  return { userId: id, email: data.user.email?.trim().toLowerCase() || null }
}

export function emailPerson(request: NextRequest): CrmPerson | null {
  const email = normaliseEmailInput(request.nextUrl.searchParams.get('email'))
  return email ? { userId: null, email } : null
}

type Kind = 'tags' | 'notes' | 'outreach'

/** Shared handling for the account and email-keyed routes. Call after requireAdmin(). */
export async function handleCrm(kind: Kind, request: NextRequest, actorId: string, userId?: string) {
  try {
    const admin = getAdminSupabase()
    const person = userId !== undefined ? await accountPerson(admin, userId) : emailPerson(request)
    if (!person) return userId !== undefined ? notFound('Person not found') : badRequest('Add a valid email address.')
    const body = request.method === 'GET' ? {} : await readBody(request)
    if (request.method === 'DELETE' && !body.id) body.id = request.nextUrl.searchParams.get('id')
    if (kind === 'tags') return await tags(admin, request.method, body, person, actorId)
    if (kind === 'notes') return await notes(admin, request.method, body, person, actorId)
    return await outreach(admin, request.method, body, person, actorId)
  } catch (err) {
    console.error(`admin ${kind}:`, err)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }
}

type TagRow = Keyed & { tag: string; created_at: string }

async function tags(admin: SupabaseClient, method: string, body: Record<string, unknown>, person: CrmPerson, actorId: string) {
  if (method === 'GET' || method === 'POST') {
    const { rows, error } = await loadPersonRows<TagRow>(admin, 'admin_person_tags', TAG_COLUMNS, person, 'created_at')
    if (error) return dbErrorResponse(error, 'admin tags')
    if (method === 'GET') return NextResponse.json({ tags: rows })

    const tag = normaliseTag(body.tag)
    if (!tag) return badRequest('Use letters, numbers and hyphens, up to 40 characters.')
    const existing = rows.find((r) => r.tag === tag)
    if (existing) return NextResponse.json({ tag: existing })
    const { data, error: insertError } = await admin
      .from('admin_person_tags')
      .insert({ ...ownerColumns(person), tag, created_by: actorId })
      .select(TAG_COLUMNS)
      .single()
    if (insertError) {
      if (insertError.code === '23505') return badRequest('That tag is already here.')
      return dbErrorResponse(insertError, 'admin tags')
    }
    return NextResponse.json({ tag: data }, { status: 201 })
  }
  if (!(await ownsRow(admin, 'admin_person_tags', body.id, person))) return notFound('Tag not found')
  const { data: row } = await admin.from('admin_person_tags').select('tag').eq('id', body.id).maybeSingle()
  const { rows } = await loadPersonRows<TagRow>(admin, 'admin_person_tags', TAG_COLUMNS, person, 'created_at')
  const ids = rows.filter((r) => r.id === body.id || r.tag === row?.tag).map((r) => r.id)
  const { error } = await admin.from('admin_person_tags').delete().in('id', ids)
  if (error) return dbErrorResponse(error, 'admin tags')
  return NextResponse.json({ success: true })
}

function cleanNote(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const note = value.trim()
  return note && note.length <= 4000 ? note : null
}

async function notes(admin: SupabaseClient, method: string, body: Record<string, unknown>, person: CrmPerson, actorId: string) {
  if (method === 'GET') {
    const { rows, error } = await loadPersonRows(admin, 'admin_person_notes', NOTE_COLUMNS, person, 'created_at')
    if (error) return dbErrorResponse(error, 'admin notes')
    return NextResponse.json({ notes: rows })
  }
  if (method === 'POST') {
    const note = cleanNote(body.note)
    if (!note) return badRequest('Write a note of up to 4000 characters.')
    const { data, error } = await admin
      .from('admin_person_notes')
      .insert({ ...ownerColumns(person), note, created_by: actorId })
      .select(NOTE_COLUMNS)
      .single()
    if (error) return dbErrorResponse(error, 'admin notes')
    return NextResponse.json({ note: data }, { status: 201 })
  }
  if (!(await ownsRow(admin, 'admin_person_notes', body.id, person))) return notFound('Note not found')
  if (method === 'PATCH') {
    const note = cleanNote(body.note)
    if (!note) return badRequest('Write a note of up to 4000 characters.')
    const { data, error } = await admin
      .from('admin_person_notes')
      .update({ note, updated_at: new Date().toISOString() })
      .eq('id', body.id)
      .select(NOTE_COLUMNS)
      .single()
    if (error) return dbErrorResponse(error, 'admin notes')
    return NextResponse.json({ note: data })
  }
  const { error } = await admin.from('admin_person_notes').delete().eq('id', body.id)
  if (error) return dbErrorResponse(error, 'admin notes')
  return NextResponse.json({ success: true })
}

export function parseOutreach(body: Record<string, unknown>) {
  if (!hasOption(OUTREACH_CHANNELS, body.channel)) return { error: 'Choose how you got in touch.' }
  if (!hasOption(OUTREACH_DIRECTIONS, body.direction)) return { error: 'Choose who started the conversation.' }
  const summary = typeof body.summary === 'string' ? body.summary.trim() : ''
  if (!summary || summary.length > 2000) return { error: 'Add a summary of up to 2000 characters.' }
  let happenedAt = new Date().toISOString()
  if (body.happened_at != null && body.happened_at !== '') {
    const parsed = typeof body.happened_at === 'string' ? Date.parse(body.happened_at) : NaN
    if (Number.isNaN(parsed)) return { error: 'Choose a valid date.' }
    happenedAt = new Date(parsed).toISOString()
  }
  return { value: { channel: body.channel, direction: body.direction, summary, happened_at: happenedAt } }
}

export async function outreach(admin: SupabaseClient, method: string, body: Record<string, unknown>, person: CrmPerson, actorId: string) {
  if (method === 'GET') {
    const { rows, error } = await loadPersonRows(admin, 'admin_outreach_log', OUTREACH_COLUMNS, person, 'happened_at')
    if (error) return dbErrorResponse(error, 'admin outreach')
    return NextResponse.json({ entries: rows })
  }
  const parsed = parseOutreach(body)
  if (!parsed.value) return badRequest(parsed.error)
  const { data, error } = await admin
    .from('admin_outreach_log')
    .insert({
      ...ownerColumns(person),
      creator_id: person.creatorId ?? null,
      ...parsed.value,
      created_by: actorId,
    })
    .select(OUTREACH_COLUMNS)
    .single()
  if (error) return dbErrorResponse(error, 'admin outreach')
  return NextResponse.json({ entry: data }, { status: 201 })
}
