import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/moderation/duplicates/[id] — resolve a queued match candidate:
 * - confirmed_same: archive duplicate experience (repointing references) or mark submission duplicate
 * - linked_event_at_venue: link source experience/submission to candidate venue without merging
 * - distinct_keep_both / dismissed: keep separate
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
  const resolution = typeof body.resolution === 'string' ? body.resolution : ''
  const notes =
    typeof body.resolution_notes === 'string' && body.resolution_notes.trim()
      ? body.resolution_notes.trim().slice(0, 1000)
      : null

  const validResolutions = new Set([
    'confirmed_same',
    'linked_event_at_venue',
    'distinct_keep_both',
    'dismissed',
  ])
  if (!validResolutions.has(resolution)) {
    return NextResponse.json({ error: 'Invalid duplicate resolution.' }, { status: 400 })
  }

  const admin = getAdminSupabase()
  const { data: candidate, error: fetchErr } = await admin
    .from('experience_match_candidates')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchErr || !candidate) {
    return NextResponse.json({ error: 'Match candidate not found.' }, { status: 404 })
  }

  const nowIso = new Date().toISOString()

  if (resolution === 'confirmed_same') {
    if (candidate.source_experience_id) {
      // Safely repoint foreign keys to the surviving canonical experience, then archive duplicate
      await admin
        .from('saved_items')
        .update({ experience_id: candidate.candidate_experience_id })
        .eq('experience_id', candidate.source_experience_id)

      await admin
        .from('travel_guide_places')
        .update({ experience_id: candidate.candidate_experience_id })
        .eq('experience_id', candidate.source_experience_id)

      await admin
        .from('experiences')
        .update({ status: 'archived' })
        .eq('id', candidate.source_experience_id)
    }

    if (candidate.submission_id) {
      await admin
        .from('experience_submissions')
        .update({
          status: 'duplicate',
          duplicate_of_experience_id: candidate.candidate_experience_id,
          reviewed_by: user.id,
          reviewed_at: nowIso,
        })
        .eq('id', candidate.submission_id)
    }
  } else if (resolution === 'linked_event_at_venue') {
    if (candidate.source_experience_id) {
      await admin
        .from('experiences')
        .update({ venue_experience_id: candidate.candidate_experience_id })
        .eq('id', candidate.source_experience_id)
    }
    if (candidate.submission_id) {
      await admin
        .from('experience_submissions')
        .update({ venue_experience_id: candidate.candidate_experience_id })
        .eq('id', candidate.submission_id)
    }
  }

  const { error: updErr } = await admin
    .from('experience_match_candidates')
    .update({
      status: resolution,
      resolution_notes: notes,
      reviewed_by: user.id,
      reviewed_at: nowIso,
    })
    .eq('id', id)

  if (updErr) {
    return NextResponse.json({ error: 'Failed to update duplicate candidate.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: user.id,
    action: `moderation.duplicate.${resolution}`,
    targetType: 'experience_match_candidate',
    targetId: id,
    meta: {
      source_experience_id: candidate.source_experience_id,
      submission_id: candidate.submission_id,
      candidate_experience_id: candidate.candidate_experience_id,
    },
  })

  return NextResponse.json({ success: true })
}
