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

  const [subRes, dupRes, boardRes, repRes, claimRes, creditBoardRes] = await Promise.all([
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
    admin
      .from('board_claim_requests')
      .select(
        'id, itinerary_id, claimant_name, claimant_email, claimant_handle, message, status, created_at, reviewed_at, reviewed_by'
      )
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(100),
    admin
      .from('itineraries')
      .select(
        'id, name, public_slug, published_at, claim_enabled, public_credit_label, public_credit_handle, public_credit_approved'
      )
      .not('published_at', 'is', null)
      .not('public_slug', 'is', null)
      .or('claim_enabled.eq.true,public_credit_label.not.is.null')
      .order('published_at', { ascending: false })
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
  const rawClaims = isMissingTable(claimRes.error) ? [] : (claimRes.data ?? [])
  const creditBoards = isMissingTable(creditBoardRes.error) ? [] : (creditBoardRes.data ?? [])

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

  const claimBoardIds = [
    ...new Set(rawClaims.map((c) => String(c.itinerary_id)).filter(Boolean)),
  ]
  const claimBoardMap = new Map<
    string,
    {
      id: string
      name: string
      public_slug: string | null
      public_credit_label: string | null
      public_credit_handle: string | null
      public_credit_approved: boolean
      claim_enabled: boolean
    }
  >()
  if (claimBoardIds.length > 0) {
    const { data: claimBoards, error: claimBoardError } = await admin
      .from('itineraries')
      .select(
        'id, name, public_slug, public_credit_label, public_credit_handle, public_credit_approved, claim_enabled'
      )
      .in('id', claimBoardIds)
    if (!isMissingTable(claimBoardError)) {
      for (const b of claimBoards ?? []) {
        claimBoardMap.set(String(b.id), {
          id: String(b.id),
          name: String(b.name || 'Board'),
          public_slug: b.public_slug ?? null,
          public_credit_label: b.public_credit_label ?? null,
          public_credit_handle: b.public_credit_handle ?? null,
          public_credit_approved: Boolean(b.public_credit_approved),
          claim_enabled: Boolean(b.claim_enabled),
        })
      }
    }
  }

  const claims = rawClaims.map((c) => ({
    ...c,
    board: claimBoardMap.get(String(c.itinerary_id)) ?? null,
  }))

  return NextResponse.json({
    counts: {
      submissions: submissions.length,
      duplicates: duplicates.length,
      pendingBoards: pendingBoardsCount,
      reports: enrichedReports.length,
      claims: claims.length,
    },
    submissions,
    duplicates,
    boards,
    reports: enrichedReports,
    claims,
    creditBoards,
  })
}
