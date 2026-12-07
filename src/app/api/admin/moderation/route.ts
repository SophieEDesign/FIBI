import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { loadSubmitterSummaries } from '@/lib/experiences/submitters'

export const dynamic = 'force-dynamic'

function isMissingTable(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    err.code === '42703' ||
    /does not exist|schema cache/i.test(err.message || '')
  )
}

/**
 * GET /api/admin/moderation — load pending submissions, duplicate candidates,
 * pending creator collections, and open reports for the Admin Moderation workspace.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const admin = getAdminSupabase()

  const [subRes, dupRes, boardRes, repRes] = await Promise.all([
    admin
      .from('experience_submissions')
      .select('*')
      .in('status', ['pending', 'needs_changes'])
      .order('created_at', { ascending: true })
      .limit(100),
    admin
      .from('experience_match_candidates')
      .select('*')
      .eq('status', 'pending')
      .order('confidence_score', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(100),
    admin
      .from('itineraries')
      .select(
        'id, name, user_id, public_slug, public_description, published_at, directory_status, directory_submitted_at, directory_featured, directory_moderation_note'
      )
      .not('published_at', 'is', null)
      .in('directory_status', ['pending_review', 'approved'])
      .order('directory_submitted_at', { ascending: true, nullsFirst: false })
      .limit(100),
    admin
      .from('experience_reports')
      .select('*')
      .eq('status', 'open')
      .order('created_at', { ascending: true })
      .limit(100),
  ])

  const rawSubmissions = isMissingTable(subRes.error) ? [] : (subRes.data ?? [])
  const submitterIds = rawSubmissions
    .map((s) => (s.submitted_by ? String(s.submitted_by) : null))
    .filter((id): id is string => Boolean(id))
  const submitterMap = await loadSubmitterSummaries(admin, submitterIds)
  const submissions = rawSubmissions.map((s) => ({
    ...s,
    submitter: s.submitted_by
      ? submitterMap.get(String(s.submitted_by)) ?? null
      : null,
  }))
  const rawDuplicates = isMissingTable(dupRes.error) ? [] : (dupRes.data ?? [])
  const boards = isMissingTable(boardRes.error) ? [] : (boardRes.data ?? [])
  const reports = isMissingTable(repRes.error) ? [] : (repRes.data ?? [])

  // Enrich duplicate candidates and reports with experience names/slugs
  const expIds = new Set<string>()
  for (const d of rawDuplicates) {
    if (d.source_experience_id) expIds.add(String(d.source_experience_id))
    if (d.candidate_experience_id) expIds.add(String(d.candidate_experience_id))
  }
  for (const r of reports) {
    if (r.target_type === 'experience' && r.target_id) expIds.add(String(r.target_id))
  }

  const expMap = new Map<string, { id: string; slug: string; name: string; where_label: string | null }>()
  if (expIds.size > 0) {
    const { data: exps } = await admin
      .from('experiences')
      .select('id, slug, name, where_label')
      .in('id', [...expIds])
    for (const e of exps ?? []) {
      expMap.set(String(e.id), {
        id: String(e.id),
        slug: String(e.slug),
        name: String(e.name),
        where_label: e.where_label ?? null,
      })
    }
  }

  const subMap = new Map<string, { id: string; name: string; city: string | null }>()
  for (const s of submissions) {
    subMap.set(String(s.id), { id: String(s.id), name: String(s.name), city: s.city ?? null })
  }

  const duplicates = rawDuplicates.map((d) => ({
    ...d,
    source_experience: d.source_experience_id ? expMap.get(String(d.source_experience_id)) ?? null : null,
    submission: d.submission_id ? subMap.get(String(d.submission_id)) ?? null : null,
    candidate_experience: expMap.get(String(d.candidate_experience_id)) ?? null,
  }))

  const enrichedReports = reports.map((r) => ({
    ...r,
    target_experience:
      r.target_type === 'experience' ? expMap.get(String(r.target_id)) ?? null : null,
  }))

  const pendingBoardsCount = boards.filter((b) => b.directory_status === 'pending_review').length

  return NextResponse.json({
    counts: {
      submissions: submissions.length,
      duplicates: duplicates.length,
      pendingBoards: pendingBoardsCount,
      reports: enrichedReports.length,
    },
    submissions,
    duplicates,
    boards,
    reports: enrichedReports,
  })
}
