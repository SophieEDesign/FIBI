import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { loadAllPeople, parsePeopleFilters } from '@/lib/admin-people-query'
import { mailingListCsv, peopleCsv } from '@/lib/admin-people-export'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { csvResponse } from '@/lib/csv'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** GET /api/admin/emails/contacts/export?tab=accounts|website */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  try {
    const admin = getAdminSupabase()
    const params = request.nextUrl.searchParams
    const website = params.get('tab') === 'website'
    const status = params.get('status') ?? 'subscribed'
    const csv = website
      ? await mailingListCsv(admin, status)
      : peopleCsv(await loadAllPeople(admin, parsePeopleFilters(params)))
    await writeAdminAuditLog(admin, {
      actorId: auth.userId,
      action: 'contacts.export',
      targetType: website ? 'mailing_list' : 'people',
      meta: website ? { status } : { filters: parsePeopleFilters(params) },
    })
    return csvResponse(website ? 'fibi-mailing-list' : 'fibi-contacts', csv)
  } catch (err) {
    console.error('admin contacts export:', err)
    return NextResponse.json({ error: 'Could not export contacts' }, { status: 500 })
  }
}
