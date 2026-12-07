import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'

export const dynamic = 'force-dynamic'

const VALID_OCC_STATUS = new Set(['scheduled', 'cancelled', 'postponed', 'sold_out', 'past'])

function nullableText(val: unknown): string | null {
  return typeof val === 'string' && val.trim() ? val.trim() : null
}

function nullableInt(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null
  const n = Number(val)
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id: experienceId } = await params
  const body = await request.json().catch(() => ({}))
  const startDate = nullableText(body.start_date)
  if (!startDate) {
    return NextResponse.json({ error: 'Start date is required.' }, { status: 400 })
  }

  const admin = getAdminSupabase()
  const { data: exp } = await admin
    .from('experiences')
    .select('id, venue_experience_id')
    .eq('id', experienceId)
    .maybeSingle()

  if (!exp) {
    return NextResponse.json({ error: 'Experience not found.' }, { status: 404 })
  }

  const status =
    typeof body.status === 'string' && VALID_OCC_STATUS.has(body.status)
      ? body.status
      : 'scheduled'

  const { data, error } = await admin
    .from('experience_occurrences')
    .insert({
      experience_id: experienceId,
      venue_experience_id: nullableText(body.venue_experience_id) ?? exp.venue_experience_id ?? null,
      occurrence_key: nullableText(body.occurrence_key),
      label: nullableText(body.label),
      starts_at: nullableText(body.starts_at),
      start_date: startDate,
      end_date: nullableText(body.end_date),
      official_url: nullableText(body.official_url),
      booking_url: nullableText(body.booking_url),
      status,
      adult_ticket_pence: nullableInt(body.adult_ticket_pence),
      child_ticket_pence: nullableInt(body.child_ticket_pence),
    })
    .select('*')
    .single()

  if (error || !data) {
    console.error('Admin create occurrence error:', error)
    return NextResponse.json({ error: 'Failed to add occurrence.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.occurrence_create',
    targetType: 'experience_occurrence',
    targetId: data.id,
    meta: { experience_id: experienceId, start_date: startDate },
  })

  return NextResponse.json({ occurrence: data }, { status: 201 })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id: experienceId } = await params
  const body = await request.json().catch(() => ({}))
  const occurrenceId = nullableText(body.occurrence_id)
  if (!occurrenceId) {
    return NextResponse.json({ error: 'occurrence_id is required.' }, { status: 400 })
  }

  const patch: Record<string, unknown> = {}
  if ('label' in body) patch.label = nullableText(body.label)
  if ('occurrence_key' in body) patch.occurrence_key = nullableText(body.occurrence_key)
  if ('start_date' in body && nullableText(body.start_date)) {
    patch.start_date = nullableText(body.start_date)
  }
  if ('end_date' in body) patch.end_date = nullableText(body.end_date)
  if ('official_url' in body) patch.official_url = nullableText(body.official_url)
  if ('booking_url' in body) patch.booking_url = nullableText(body.booking_url)
  if ('adult_ticket_pence' in body) patch.adult_ticket_pence = nullableInt(body.adult_ticket_pence)
  if ('child_ticket_pence' in body) patch.child_ticket_pence = nullableInt(body.child_ticket_pence)
  if (typeof body.status === 'string' && VALID_OCC_STATUS.has(body.status)) {
    patch.status = body.status
  }

  const admin = getAdminSupabase()
  const { data, error } = await admin
    .from('experience_occurrences')
    .update(patch)
    .eq('id', occurrenceId)
    .eq('experience_id', experienceId)
    .select('*')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Failed to update occurrence.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.occurrence_update',
    targetType: 'experience_occurrence',
    targetId: occurrenceId,
    meta: { experience_id: experienceId },
  })

  return NextResponse.json({ occurrence: data })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id: experienceId } = await params
  const occurrenceId = request.nextUrl.searchParams.get('occurrenceId')
  if (!occurrenceId) {
    return NextResponse.json({ error: 'occurrenceId query parameter is required.' }, { status: 400 })
  }

  const admin = getAdminSupabase()
  const { error } = await admin
    .from('experience_occurrences')
    .delete()
    .eq('id', occurrenceId)
    .eq('experience_id', experienceId)

  if (error) {
    return NextResponse.json({ error: 'Failed to remove occurrence.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.occurrence_delete',
    targetType: 'experience_occurrence',
    targetId: occurrenceId,
    meta: { experience_id: experienceId },
  })

  return NextResponse.json({ deleted: true })
}
