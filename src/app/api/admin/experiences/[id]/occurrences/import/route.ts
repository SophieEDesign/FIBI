import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import {
  toOccurrenceUpsertRows,
  type EventImportOccurrence,
  type EventImportSource,
} from '@/lib/events/ingest'

export const dynamic = 'force-dynamic'

/**
 * POST — bulk import occurrences for one experience (editorial / CSV-mapped JSON).
 * Body: { source?: string, occurrences: EventImportOccurrence[] }
 */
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
    .select('id')
    .eq('id', experienceId)
    .maybeSingle()
  if (!exp) {
    return NextResponse.json({ error: 'Experience not found.' }, { status: 404 })
  }

  const occurrences = Array.isArray(body.occurrences)
    ? (body.occurrences as EventImportOccurrence[])
    : []
  if (occurrences.length === 0) {
    return NextResponse.json({ error: 'Provide occurrences[].' }, { status: 400 })
  }

  const source = (typeof body.source === 'string' ? body.source : 'editorial') as EventImportSource
  const { rows, errors, skipped } = toOccurrenceUpsertRows({
    experienceId,
    source,
    occurrences: occurrences.slice(0, 100),
  })

  let upserted = 0
  for (const row of rows) {
    const { error } = await admin.from('experience_occurrences').upsert(row, {
      onConflict: 'experience_id,occurrence_key',
      ignoreDuplicates: false,
    })
    if (error) {
      errors.push(`${row.occurrence_key}: ${error.message}`)
    } else {
      upserted += 1
    }
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.occurrences_import',
    targetType: 'experience',
    targetId: experienceId,
    meta: { upserted, skipped, source, error_count: errors.length },
  })

  return NextResponse.json({ upserted, skipped, errors })
}
