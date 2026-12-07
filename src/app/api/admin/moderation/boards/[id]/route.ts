import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/moderation/boards/[id] — approve, reject, unlist, or feature
 * a shared creator board in `/collections`.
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
  const status = typeof body.directory_status === 'string' ? body.directory_status : ''
  const validStatuses = new Set(['approved', 'rejected', 'unlisted'])

  if (!validStatuses.has(status)) {
    return NextResponse.json({ error: 'Invalid directory status.' }, { status: 400 })
  }

  const note =
    typeof body.directory_moderation_note === 'string' && body.directory_moderation_note.trim()
      ? body.directory_moderation_note.trim().slice(0, 800)
      : null

  const featured =
    status === 'approved' && typeof body.directory_featured === 'boolean'
      ? body.directory_featured
      : false

  const admin = getAdminSupabase()
  const nowIso = new Date().toISOString()

  const { data: updated, error } = await admin
    .from('itineraries')
    .update({
      directory_status: status,
      directory_featured: featured,
      directory_moderation_note: note,
      directory_reviewed_by: user.id,
      directory_reviewed_at: nowIso,
    })
    .eq('id', id)
    .select('id, name, public_slug, directory_status, directory_featured')
    .single()

  if (error || !updated) {
    console.error('[moderation/boards] update error:', error)
    return NextResponse.json({ error: 'Failed to update collection status.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: user.id,
    action: `moderation.board.${status}`,
    targetType: 'itinerary',
    targetId: id,
    meta: {
      public_slug: updated.public_slug,
      directory_featured: featured,
      note,
    },
  })

  return NextResponse.json({ success: true, board: updated })
}
