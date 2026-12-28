import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { CREATOR_COLUMNS, loadCreatorTracker, parseCreatorFields } from '@/lib/admin-creators'
import { badRequest, dbErrorResponse, readBody } from '@/lib/admin-crm'
import { findAccountIdByEmail } from '@/lib/admin-manual-email'
import { isFollowUpDue, ukToday } from '@/lib/admin-people-views'
import { MIGRATIONS_NEEDED } from '@/lib/schema-errors'

export const dynamic = 'force-dynamic'

/** GET /api/admin/creators?due=1 — tracker entries, claim suggestions and boards to link. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  try {
    const tracker = await loadCreatorTracker(getAdminSupabase())
    if (!tracker) return NextResponse.json({ error: MIGRATIONS_NEEDED, schema_missing: true }, { status: 503 })
    if (request.nextUrl.searchParams.get('due') === '1') {
      const today = ukToday()
      tracker.creators = tracker.creators.filter((c) => isFollowUpDue(c, today))
    }
    return NextResponse.json(tracker)
  } catch (err) {
    console.error('admin creators GET:', err)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }
}

/** POST /api/admin/creators — add an entry. An email that belongs to an account links that account. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  const body = await readBody(request)
  const parsed = parseCreatorFields(body, true)
  if ('error' in parsed) return badRequest(parsed.error)

  const admin = getAdminSupabase()
  const email = parsed.fields.email as string | null | undefined
  const userId = email ? (await findAccountIdByEmail(admin, email)) ?? null : null
  const { data, error } = await admin
    .from('admin_creator_tracker')
    .insert({ ...parsed.fields, user_id: userId, created_by: auth.userId })
    .select(CREATOR_COLUMNS)
    .single()
  if (error) {
    if (error.code === '23505') return badRequest('That claim is already in the tracker.')
    if (error.code === '23503') return badRequest('That board or claim could not be found.')
    return dbErrorResponse(error, 'admin creators POST')
  }
  return NextResponse.json({ creator: data }, { status: 201 })
}
