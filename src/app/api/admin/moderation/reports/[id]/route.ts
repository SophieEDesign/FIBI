import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/moderation/reports/[id] — resolve or dismiss an experience or collection report.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  const { user } = auth
  const { id } = await params

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const status = typeof body.status === 'string' ? body.status : ''
  if (status !== 'resolved' && status !== 'dismissed') {
    return NextResponse.json({ error: 'Choose resolved or dismissed.' }, { status: 400 })
  }

  const moderatorNotes =
    typeof body.moderator_notes === 'string' && body.moderator_notes.trim()
      ? body.moderator_notes.trim().slice(0, 1000)
      : null

  const admin = getAdminSupabase()
  const nowIso = new Date().toISOString()

  const { error } = await admin
    .from('experience_reports')
    .update({
      status,
      moderator_notes: moderatorNotes,
      reviewed_by: user.id,
      reviewed_at: nowIso,
    })
    .eq('id', id)

  if (error) {
    return NextResponse.json({ error: 'Failed to update report.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: user.id,
    action: `moderation.report.${status}`,
    targetType: 'experience_report',
    targetId: id,
    meta: { moderator_notes: moderatorNotes },
  })

  return NextResponse.json({ success: true })
}
