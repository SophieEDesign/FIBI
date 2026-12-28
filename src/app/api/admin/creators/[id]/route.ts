import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { CREATOR_COLUMNS, creatorPerson, parseCreatorFields, type CreatorRow } from '@/lib/admin-creators'
import { badRequest, dbErrorResponse, loadPersonRows, notFound, OUTREACH_COLUMNS, readBody } from '@/lib/admin-crm'
import { findAccountIdByEmail } from '@/lib/admin-manual-email'
import { UUID_REGEX } from '@/lib/utils'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

async function findCreator(admin: ReturnType<typeof getAdminSupabase>, id: string) {
  if (!UUID_REGEX.test(id)) return notFound('Entry not found')
  const { data, error } = await admin.from('admin_creator_tracker').select(CREATOR_COLUMNS).eq('id', id).maybeSingle()
  if (error) return dbErrorResponse(error, 'admin creator')
  return (data as CreatorRow | null) ?? notFound('Entry not found')
}

export async function GET(request: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params
  const admin = getAdminSupabase()
  const creator = await findCreator(admin, id)
  if (creator instanceof NextResponse) return creator
  const { rows, error } = await loadPersonRows(admin, 'admin_outreach_log', OUTREACH_COLUMNS, creatorPerson(creator), 'happened_at')
  if (error) return dbErrorResponse(error, 'admin creator')
  return NextResponse.json({ creator, outreach: rows })
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params
  const parsed = parseCreatorFields(await readBody(request), false)
  if ('error' in parsed) return badRequest(parsed.error)
  if (!Object.keys(parsed.fields).length) return badRequest('Nothing to change.')

  const admin = getAdminSupabase()
  const creator = await findCreator(admin, id)
  if (creator instanceof NextResponse) return creator
  const patch: Record<string, unknown> = { ...parsed.fields, updated_at: new Date().toISOString() }
  if ('email' in parsed.fields) {
    const email = parsed.fields.email as string | null
    patch.user_id = email ? (await findAccountIdByEmail(admin, email)) ?? null : null
  }
  const { data, error } = await admin
    .from('admin_creator_tracker')
    .update(patch)
    .eq('id', id)
    .select(CREATOR_COLUMNS)
    .single()
  if (error) {
    if (error.code === '23505') return badRequest('That claim is already in the tracker.')
    if (error.code === '23503') return badRequest('That board or claim could not be found.')
    return dbErrorResponse(error, 'admin creator')
  }
  return NextResponse.json({ creator: data })
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params
  const admin = getAdminSupabase()
  const creator = await findCreator(admin, id)
  if (creator instanceof NextResponse) return creator
  // Keep outreach that belongs to a person; only handle-only entries go with the tracker entry.
  if (creator.user_id || creator.email) {
    const { error: keepError } = await admin
      .from('admin_outreach_log')
      .update({ creator_id: null, user_id: creator.user_id, email: creator.user_id ? null : creator.email })
      .eq('creator_id', id)
    if (keepError) return dbErrorResponse(keepError, 'admin creator')
  }
  const { error } = await admin.from('admin_creator_tracker').delete().eq('id', id)
  if (error) return dbErrorResponse(error, 'admin creator')
  return NextResponse.json({ success: true })
}
