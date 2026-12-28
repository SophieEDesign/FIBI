import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { loadAllPeople, parsePeopleFilters } from '@/lib/admin-people-query'
import { peopleCsv } from '@/lib/admin-people-export'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { csvResponse } from '@/lib/csv'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** GET /api/admin/users/export — CSV of everyone matching the People filters. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  try {
    const admin = getAdminSupabase()
    const filters = parsePeopleFilters(request.nextUrl.searchParams)
    const people = await loadAllPeople(admin, filters)
    await writeAdminAuditLog(admin, {
      actorId: auth.userId,
      action: 'people.export',
      targetType: 'people',
      meta: { rows: people.length, view: filters.view, tag: filters.tag, state: filters.state },
    })
    return csvResponse('fibi-people', peopleCsv(people))
  } catch (err) {
    console.error('admin users export:', err)
    return NextResponse.json({ error: 'Could not export people' }, { status: 500 })
  }
}
