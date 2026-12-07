import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { getAdminSupabase } from '@/lib/admin'
import { findCanonicalExperienceMatches } from '@/lib/experiences/matching'
import { sanitizePublicSubmissionInput } from '@/lib/experiences/submissions'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

/**
 * GET /api/experiences/submissions — list the signed-in user's own community submissions.
 */
export async function GET(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth
  const { user, supabase } = auth

  if (isAnonymousUser(user)) {
    return NextResponse.json({ submissions: [] })
  }

  const { data, error } = await supabase
    .from('experience_submissions')
    .select('*')
    .eq('submitted_by', user.id)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') {
      return NextResponse.json({ submissions: [] })
    }
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }

  return NextResponse.json({ submissions: data ?? [] })
}

/**
 * POST /api/experiences/submissions — submit a place, event, or correction for editorial review.
 */
export async function POST(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth
  const { user, supabase } = auth

  if (isAnonymousUser(user)) {
    return NextResponse.json(
      { error: 'Sign in with an account to suggest an experience for the public directory.' },
      { status: 403 }
    )
  }

  const rl = rateLimit(`exp-submit:${user.id}:${clientIp(request)}`, {
    limit: 10,
    windowMs: 60 * 60 * 1000,
  })
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many submissions right now. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    )
  }

  let rawBody: Record<string, unknown>
  try {
    rawBody = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const sanitized = sanitizePublicSubmissionInput(rawBody)
  if (!sanitized.ok) {
    return NextResponse.json({ error: sanitized.error }, { status: 400 })
  }

  const payload = sanitized.data

  // Check canonical directory for potential duplicates or parent venues
  const matchResult = await findCanonicalExperienceMatches({
    name: payload.name,
    venueName: payload.venue_name,
    city: payload.city,
    country: payload.country,
    latitude: payload.latitude,
    longitude: payload.longitude,
    googlePlaceId: payload.google_place_id,
    officialUrl: payload.official_url,
    category: payload.category,
    scheduleType: payload.schedule_type,
    startDate: payload.start_date,
    endDate: payload.end_date,
  })

  const { data: inserted, error } = await supabase
    .from('experience_submissions')
    .insert({
      submitted_by: user.id,
      ...payload,
      status: 'pending',
    })
    .select('*')
    .single()

  if (error || !inserted) {
    console.error('[submissions] insert error:', error)
    return NextResponse.json(
      { error: "Couldn't save your suggestion right now. Try again shortly." },
      { status: 500 }
    )
  }

  // Queue candidate matches for admin duplicate review when service role is configured
  if (process.env.SUPABASE_SERVICE_ROLE_KEY && matchResult.candidates.length > 0) {
    try {
      const admin = getAdminSupabase()
      const candidateRows = matchResult.candidates.slice(0, 3).map((c) => ({
        source_type: 'submission' as const,
        submission_id: inserted.id,
        candidate_experience_id: c.experienceId,
        candidate_occurrence_id: c.occurrenceId,
        confidence_score: c.confidenceScore,
        suggested_relation:
          c.relation === 'exact_experience' || c.relation === 'exact_occurrence'
            ? 'duplicate'
            : c.relation === 'event_at_venue'
              ? 'event_at_venue'
              : c.relation === 'new_occurrence_of_experience'
                ? 'occurrence_of_experience'
                : 'uncertain',
        match_reasons: c.reasons,
        status: 'pending',
      }))
      await admin.from('experience_match_candidates').insert(candidateRows)
    } catch (queueErr) {
      console.warn('[submissions] failed to queue match candidates:', queueErr)
    }
  }

  return NextResponse.json({
    submission: inserted,
    potentialMatches: matchResult.candidates.slice(0, 3),
  })
}
