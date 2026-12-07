import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { slugify } from '@/lib/slugify'

export const dynamic = 'force-dynamic'

async function buildUniqueExperienceSlug(admin: ReturnType<typeof getAdminSupabase>, name: string): Promise<string> {
  const base = slugify(name || 'experience').slice(0, 96) || 'experience'
  const { data: clash } = await admin
    .from('experiences')
    .select('id')
    .eq('slug', base)
    .maybeSingle()
  if (!clash) return base
  return `${base}-${Math.random().toString(36).slice(2, 7)}`
}

/**
 * POST /api/admin/moderation/submissions/[id] — approve, link to venue/occurrence,
 * mark duplicate, request changes, or reject a community submission.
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
  const action = typeof body.action === 'string' ? body.action : ''
  const moderatorNotes =
    typeof body.moderator_notes === 'string' && body.moderator_notes.trim()
      ? body.moderator_notes.trim().slice(0, 1000)
      : null

  const admin = getAdminSupabase()
  const { data: sub, error: fetchErr } = await admin
    .from('experience_submissions')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchErr || !sub) {
    return NextResponse.json({ error: 'Submission not found.' }, { status: 404 })
  }

  const nowIso = new Date().toISOString()

  if (action === 'approve_new_experience' || action === 'approve_event_at_venue') {
    const publishNow = body.publish === true
    const venueExperienceId =
      action === 'approve_event_at_venue'
        ? (typeof body.venue_experience_id === 'string' && body.venue_experience_id.trim()) ||
          sub.venue_experience_id
        : sub.venue_experience_id

    const slug = await buildUniqueExperienceSlug(admin, String(sub.name))
    const hasVerifiedPrices =
      sub.adult_ticket_pence != null || sub.child_ticket_pence != null || sub.parking_pence != null
    const isFree =
      sub.adult_ticket_pence === 0 &&
      (sub.child_ticket_pence == null || sub.child_ticket_pence === 0)

    const { data: createdExp, error: expErr } = await admin
      .from('experiences')
      .insert({
        slug,
        venue_experience_id: venueExperienceId || null,
        name: sub.name,
        summary: sub.summary,
        description: sub.description,
        category: sub.category || 'day_out',
        experience_type:
          action === 'approve_event_at_venue' ? 'event' : sub.experience_type || 'place',
        where_label:
          sub.where_label || [sub.city, sub.country].filter(Boolean).join(', ') || null,
        venue_name: sub.venue_name,
        formatted_address: sub.formatted_address,
        city: sub.city,
        country: sub.country || 'United Kingdom',
        latitude: sub.latitude,
        longitude: sub.longitude,
        google_place_id: action === 'approve_event_at_venue' ? null : sub.google_place_id,
        schedule_type: sub.schedule_type || 'permanent',
        start_date: sub.start_date,
        end_date: sub.end_date,
        recurrence_note: sub.recurrence_note,
        official_url: sub.official_url,
        normalized_official_url: sub.normalized_official_url,
        booking_url: sub.booking_url,
        adult_ticket_pence: sub.adult_ticket_pence,
        child_ticket_pence: sub.child_ticket_pence,
        parking_pence: sub.parking_pence,
        price_note: sub.price_note,
        price_status: isFree ? 'free' : hasVerifiedPrices ? 'estimated' : 'unknown',
        price_source: hasVerifiedPrices ? 'community_verified' : 'editorial',
        price_source_url: sub.verification_source_url || sub.official_url,
        price_verified_at: hasVerifiedPrices ? nowIso : null,
        status: publishNow ? 'published' : 'draft',
        origin_source: 'community',
        source_attribution: 'Community suggestion verified by FIBI',
        published_at: publishNow ? nowIso : null,
      })
      .select('id, slug')
      .single()

    if (expErr || !createdExp) {
      console.error('[moderation/submissions] create experience error:', expErr)
      return NextResponse.json(
        { error: expErr?.message || 'Failed to create canonical experience.' },
        { status: 500 }
      )
    }

    await admin
      .from('experience_submissions')
      .update({
        status: 'approved',
        published_experience_id: createdExp.id,
        venue_experience_id: venueExperienceId || null,
        moderator_notes: moderatorNotes,
        reviewed_by: user.id,
        reviewed_at: nowIso,
      })
      .eq('id', id)

    await admin
      .from('experience_match_candidates')
      .update({
        status: action === 'approve_event_at_venue' ? 'linked_event_at_venue' : 'distinct_keep_both',
        reviewed_by: user.id,
        reviewed_at: nowIso,
      })
      .eq('submission_id', id)
      .eq('status', 'pending')

    await writeAdminAuditLog(admin, {
      actorId: user.id,
      action: `moderation.submission.${action}`,
      targetType: 'experience_submission',
      targetId: id,
      meta: {
        published_experience_id: createdExp.id,
        slug: createdExp.slug,
        publishNow,
      },
    })

    return NextResponse.json({
      success: true,
      experience: createdExp,
    })
  }

  if (action === 'approve_occurrence') {
    const targetExperienceId =
      (typeof body.target_experience_id === 'string' && body.target_experience_id.trim()) ||
      sub.target_experience_id
    if (!targetExperienceId || !sub.start_date) {
      return NextResponse.json(
        { error: 'Target experience and start date are required to add an occurrence.' },
        { status: 400 }
      )
    }

    const { data: occ, error: occErr } = await admin
      .from('experience_occurrences')
      .insert({
        experience_id: targetExperienceId,
        venue_experience_id: sub.venue_experience_id || null,
        label: sub.name,
        start_date: sub.start_date,
        end_date: sub.end_date,
        official_url: sub.official_url,
        booking_url: sub.booking_url,
        adult_ticket_pence: sub.adult_ticket_pence,
        child_ticket_pence: sub.child_ticket_pence,
        status: 'scheduled',
      })
      .select('id')
      .single()

    if (occErr || !occ) {
      return NextResponse.json(
        { error: occErr?.message || 'Failed to create occurrence.' },
        { status: 500 }
      )
    }

    await admin
      .from('experience_submissions')
      .update({
        status: 'approved',
        published_experience_id: targetExperienceId,
        moderator_notes: moderatorNotes,
        reviewed_by: user.id,
        reviewed_at: nowIso,
      })
      .eq('id', id)

    await writeAdminAuditLog(admin, {
      actorId: user.id,
      action: 'moderation.submission.approve_occurrence',
      targetType: 'experience_submission',
      targetId: id,
      meta: { target_experience_id: targetExperienceId, occurrence_id: occ.id },
    })

    return NextResponse.json({ success: true, occurrence_id: occ.id })
  }

  if (action === 'mark_duplicate') {
    const duplicateId =
      typeof body.duplicate_of_experience_id === 'string' && body.duplicate_of_experience_id.trim()
        ? body.duplicate_of_experience_id.trim()
        : null

    await admin
      .from('experience_submissions')
      .update({
        status: 'duplicate',
        duplicate_of_experience_id: duplicateId,
        moderator_notes: moderatorNotes,
        reviewed_by: user.id,
        reviewed_at: nowIso,
      })
      .eq('id', id)

    await admin
      .from('experience_match_candidates')
      .update({
        status: 'confirmed_same',
        reviewed_by: user.id,
        reviewed_at: nowIso,
      })
      .eq('submission_id', id)
      .eq('status', 'pending')

    await writeAdminAuditLog(admin, {
      actorId: user.id,
      action: 'moderation.submission.mark_duplicate',
      targetType: 'experience_submission',
      targetId: id,
      meta: { duplicate_of_experience_id: duplicateId },
    })

    return NextResponse.json({ success: true })
  }

  if (action === 'needs_changes' || action === 'reject') {
    const nextStatus = action === 'needs_changes' ? 'needs_changes' : 'rejected'
    await admin
      .from('experience_submissions')
      .update({
        status: nextStatus,
        moderator_notes: moderatorNotes,
        reviewed_by: user.id,
        reviewed_at: nowIso,
      })
      .eq('id', id)

    await admin
      .from('experience_match_candidates')
      .update({
        status: 'dismissed',
        reviewed_by: user.id,
        reviewed_at: nowIso,
      })
      .eq('submission_id', id)
      .eq('status', 'pending')

    await writeAdminAuditLog(admin, {
      actorId: user.id,
      action: `moderation.submission.${action}`,
      targetType: 'experience_submission',
      targetId: id,
      meta: { moderator_notes: moderatorNotes },
    })

    return NextResponse.json({ success: true })
  }

  return NextResponse.json({ error: 'Unknown moderation action.' }, { status: 400 })
}
