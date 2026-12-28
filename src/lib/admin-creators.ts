import type { SupabaseClient } from '@supabase/supabase-js'
import { normaliseEmailInput, type CrmPerson } from '@/lib/admin-crm'
import { loadAllRows } from '@/lib/admin-people-query'
import { CREATOR_KINDS, CREATOR_PLATFORMS, CREATOR_STATUSES, hasOption } from '@/lib/admin-people-views'
const ANY_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const CREATOR_COLUMNS =
  'id, user_id, email, name, handle, platform, kind, status, next_follow_up_on, feedback_notes, board_itinerary_id, claim_request_id, created_at, updated_at'

export type CreatorRow = {
  id: string
  user_id: string | null
  email: string | null
  name: string
  handle: string | null
  platform: string
  kind: string
  status: string
  next_follow_up_on: string | null
  feedback_notes: string | null
  board_itinerary_id: string | null
  claim_request_id: string | null
  created_at: string
  updated_at: string
}

type Claim = {
  id: string
  itinerary_id: string
  claimant_name: string
  claimant_email: string
  claimant_handle: string | null
  status: string
  created_at: string
}

type Board = { id: string; name: string; public_slug: string | null }

export function creatorPerson(c: Pick<CreatorRow, 'id' | 'user_id' | 'email'>): CrmPerson {
  return { userId: c.user_id, email: c.email, creatorId: c.id }
}

const lower = (v: string | null | undefined) => v?.trim().toLowerCase() ?? ''

export async function loadCreatorTracker(admin: SupabaseClient) {
  const creators = await loadAllRows<CreatorRow>((from, to) =>
    admin.from('admin_creator_tracker').select(CREATOR_COLUMNS).order('created_at', { ascending: false }).order('id').range(from, to)
  )
  if (!creators) return null

  const [claims, outreach, { data: boardData }] = await Promise.all([
    loadAllRows<Claim>((from, to) =>
      admin
        .from('board_claim_requests')
        .select('id, itinerary_id, claimant_name, claimant_email, claimant_handle, status, created_at')
        .order('created_at', { ascending: false })
        .range(from, to)
    ),
    loadAllRows<{ user_id: string | null; email: string | null; creator_id: string | null; happened_at: string }>(
      (from, to) =>
        admin
          .from('admin_outreach_log')
          .select('id, user_id, email, creator_id, happened_at')
          .order('happened_at', { ascending: false })
          .range(from, to)
    ),
    admin
      .from('itineraries')
      .select('id, name, public_slug')
      .not('published_at', 'is', null)
      .order('name', { ascending: true })
      .limit(500),
  ])

  const claimList = [...(claims ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))
  const boards = new Map<string, Board>(((boardData ?? []) as Board[]).map((b) => [b.id, b]))
  const missing = [
    ...new Set(
      [...creators.map((c) => c.board_itinerary_id), ...claimList.map((c) => c.itinerary_id)].filter(
        (id): id is string => Boolean(id) && !boards.has(id!)
      )
    ),
  ]
  if (missing.length) {
    const { data } = await admin.from('itineraries').select('id, name, public_slug').in('id', missing.slice(0, 200))
    for (const b of (data ?? []) as Board[]) boards.set(b.id, b)
  }

  const lastBy = new Map<string, string>()
  for (const o of outreach ?? []) {
    for (const k of [o.user_id, o.email, o.creator_id]) {
      if (k && (!lastBy.has(k) || lastBy.get(k)! < o.happened_at)) lastBy.set(k, o.happened_at)
    }
  }

  const rows = creators.map((c) => {
    const claim =
      claimList.find((r) => r.id === c.claim_request_id) ??
      (c.email ? claimList.find((r) => lower(r.claimant_email) === c.email) : undefined)
    const board = c.board_itinerary_id ? boards.get(c.board_itinerary_id) : undefined
    const last = [c.id, c.user_id, c.email]
      .map((k) => (k ? lastBy.get(k) : undefined))
      .filter((d): d is string => Boolean(d))
      .sort()
      .pop()
    return {
      ...c,
      last_outreach_at: last ?? null,
      claim_status: claim?.status ?? null,
      board_name: board?.name ?? null,
      board_slug: board?.public_slug ?? null,
    }
  })

  const trackedClaims = new Set(creators.map((c) => c.claim_request_id).filter(Boolean))
  const trackedEmails = new Set(creators.map((c) => c.email).filter(Boolean))
  const suggested = new Set<string>()
  const suggestions = claimList
    .filter((r) => {
      const email = lower(r.claimant_email)
      if (!['pending', 'approved'].includes(r.status)) return false
      if (trackedClaims.has(r.id) || trackedEmails.has(email) || suggested.has(email)) return false
      suggested.add(email)
      return true
    })
    .slice(0, 50)
    .map((r) => ({ ...r, board_name: boards.get(r.itinerary_id)?.name ?? null }))

  return { creators: rows, suggestions, boards: [...boards.values()] }
}

function optionalText(value: unknown, max: number): string | null | undefined {
  if (value === null || value === '') return null
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  return text.length <= max ? text || null : undefined
}

/** Validates creator fields. Returns an error message or the columns to save. */
export function parseCreatorFields(
  body: Record<string, unknown>,
  creating: boolean
): { error: string } | { fields: Record<string, unknown> } {
  const fields: Record<string, unknown> = {}
  if (creating || body.name !== undefined) {
    const name = optionalText(body.name, 120)
    if (!name) return { error: 'Add a name.' }
    fields.name = name
  }
  const text = [
    ['handle', 100, 'Keep the handle under 100 characters.'],
    ['feedback_notes', 4000, 'Keep feedback notes under 4000 characters.'],
  ] as const
  for (const [key, max, message] of text) {
    if (body[key] === undefined) continue
    const value = optionalText(body[key], max)
    if (value === undefined) return { error: message }
    fields[key] = key === 'handle' && value ? value.replace(/^@+/, '') || null : value
  }
  const choices = [
    ['platform', CREATOR_PLATFORMS, 'Choose a platform.'],
    ['kind', CREATOR_KINDS, 'Choose creator or beta.'],
    ['status', CREATOR_STATUSES, 'Choose a status.'],
  ] as const
  for (const [key, options, message] of choices) {
    if (body[key] === undefined) continue
    if (!hasOption(options as Record<string, string>, body[key])) return { error: message }
    fields[key] = body[key]
  }
  if (body.next_follow_up_on !== undefined) {
    const value = body.next_follow_up_on
    if (value === null || value === '') fields.next_follow_up_on = null
    else if (
      typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(Date.parse(value)) &&
      new Date(value).toISOString().startsWith(value)
    ) {
      fields.next_follow_up_on = value
    } else return { error: 'Choose a valid follow-up date.' }
  }
  for (const key of ['board_itinerary_id', 'claim_request_id'] as const) {
    const value = body[key]
    if (value === undefined) continue
    if (value === null || value === '') fields[key] = null
    else if (typeof value === 'string' && ANY_UUID.test(value)) fields[key] = value
    else return { error: key === 'board_itinerary_id' ? 'Choose a valid board.' : 'That claim could not be found.' }
  }
  if (body.email !== undefined) {
    if (body.email === null || body.email === '') fields.email = null
    else {
      const email = normaliseEmailInput(body.email)
      if (!email) return { error: 'Add a valid email address.' }
      fields.email = email
    }
  }
  return { fields }
}
