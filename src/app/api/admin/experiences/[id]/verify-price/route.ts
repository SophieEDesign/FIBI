import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'

export const dynamic = 'force-dynamic'

const VALID_SOURCES = new Set(['editorial', 'official_site', 'community_verified', 'provider'])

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
    .select('*')
    .eq('id', experienceId)
    .maybeSingle()

  if (!exp) {
    return NextResponse.json({ error: 'Experience not found.' }, { status: 404 })
  }

  const sourceType =
    typeof body.source_type === 'string' && VALID_SOURCES.has(body.source_type)
      ? body.source_type
      : exp.price_source || 'official_site'

  const sourceUrl =
    typeof body.source_url === 'string' && body.source_url.trim()
      ? body.source_url.trim()
      : exp.price_source_url || exp.official_url || null

  const nowIso = new Date().toISOString()

  const { data: snapshot, error: snapErr } = await admin
    .from('experience_price_sources')
    .insert({
      experience_id: experienceId,
      occurrence_id: typeof body.occurrence_id === 'string' && body.occurrence_id ? body.occurrence_id : null,
      source_type: sourceType,
      source_url: sourceUrl,
      adult_ticket_pence: exp.adult_ticket_pence,
      child_ticket_pence: exp.child_ticket_pence,
      parking_pence: exp.parking_pence,
      stay_per_night_pence: exp.stay_per_night_pence,
      currency: exp.currency || 'GBP',
      verified_at: nowIso,
      verified_by: auth.userId,
      notes: typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : null,
    })
    .select('*')
    .single()

  if (snapErr || !snapshot) {
    return NextResponse.json({ error: 'Failed to record price verification.' }, { status: 500 })
  }

  const { data: updatedExp } = await admin
    .from('experiences')
    .update({
      price_verified_at: nowIso,
      price_source: sourceType,
      price_source_url: sourceUrl,
    })
    .eq('id', experienceId)
    .select('*')
    .single()

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.verify_price',
    targetType: 'experience',
    targetId: experienceId,
    meta: { source_type: sourceType, verified_at: nowIso },
  })

  return NextResponse.json({
    price_source: snapshot,
    experience: updatedExp ?? exp,
  })
}
