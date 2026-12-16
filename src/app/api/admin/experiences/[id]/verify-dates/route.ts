import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'

export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id: experienceId } = await params
  const body = await request.json().catch(() => ({}))
  const admin = getAdminSupabase()

  const { data: exp } = await admin
    .from('experiences')
    .select('id, schedule_type, experience_type, start_date, end_date')
    .eq('id', experienceId)
    .maybeSingle()

  if (!exp) {
    return NextResponse.json({ error: 'Experience not found.' }, { status: 404 })
  }

  const { count } = await admin
    .from('experience_occurrences')
    .select('id', { count: 'exact', head: true })
    .eq('experience_id', experienceId)
    .neq('status', 'past')

  const hasDates = Boolean(exp.start_date || exp.end_date || (count && count > 0))
  if (!hasDates) {
    return NextResponse.json(
      { error: 'Add start/end dates or an occurrence before verifying.' },
      { status: 400 }
    )
  }

  const nowIso = new Date().toISOString()
  const { data: updated, error } = await admin
    .from('experiences')
    .update({ dates_verified_at: nowIso })
    .eq('id', experienceId)
    .select('*')
    .single()

  if (error || !updated) {
    return NextResponse.json({ error: 'Failed to verify dates.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.verify_dates',
    targetType: 'experience',
    targetId: experienceId,
    meta: {
      verified_at: nowIso,
      notes: typeof body.notes === 'string' ? body.notes : null,
    },
  })

  return NextResponse.json({ experience: updated })
}
