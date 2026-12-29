import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { getAdminSupabase } from '@/lib/admin'
import { findCanonicalExperienceMatches } from '@/lib/experiences/matching'
import {
  isHoneypotFilled,
  sanitizePublicSubmissionInput,
  toPublicSubmissionView,
} from '@/lib/experiences/submissions'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import type { User } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

const PUBLIC_SUBMISSION_COLUMNS =
  'id, name, summary, category, experience_type, city, country, where_label, status, published_experience_id, created_at'

async function optionalRealUser(request: NextRequest): Promise<{
  user: User
  supabase: SupabaseClient
} | null> {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return null
  if (isAnonymousUser(auth.user)) return null
  return { user: auth.user, supabase: auth.supabase }
}

async function attachPublishedSlugs(
  rows: Array<Record<string, unknown>>
): Promise<Array<Record<string, unknown>>> {
  const ids = [
    ...new Set(
      rows
        .map((row) => (typeof row.published_experience_id === 'string' ? row.published_experience_id : null))
        .filter((id): id is string => Boolean(id))
    ),
  ]
  if (ids.length === 0) return rows
  try {
    const admin = getAdminSupabase()
    const { data } = await admin.from('experiences').select('id, slug, status').in('id', ids)
    const slugById = new Map<string, string>()
    for (const exp of data ?? []) {
      if (exp.status === 'published' && exp.slug) slugById.set(String(exp.id), String(exp.slug))
    }
    return rows.map((row) => {
      const id = typeof row.published_experience_id === 'string' ? row.published_experience_id : null
      return id && slugById.has(id) ? { ...row, published_slug: slugById.get(id) } : row
    })
  } catch {
    return rows
  }
}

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
    .select(PUBLIC_SUBMISSION_COLUMNS)
    .eq('submitted_by', user.id)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') {
      return NextResponse.json({ submissions: [] })
    }
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }

  const withSlugs = await attachPublishedSlugs((data ?? []) as Array<Record<string, unknown>>)
  return NextResponse.json({
    submissions: withSlugs.map((row) => toPublicSubmissionView(row)).filter(Boolean),
  })
}

/**
 * POST /api/experiences/submissions — submit a place, event, or correction for editorial review.
 * Signed-in accounts insert as themselves. Guests insert via the service role with submitted_by null.
 */
export async function POST(request: NextRequest) {
  const signedIn = await optionalRealUser(request)
  const ip = clientIp(request)

  const rl = signedIn
    ? rateLimit(`exp-submit:${signedIn.user.id}:${ip}`, {
        limit: 10,
        windowMs: 60 * 60 * 1000,
      })
    : rateLimit(`exp-submit:guest:${ip}`, {
        limit: 5,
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

  if (isHoneypotFilled(rawBody)) {
    return NextResponse.json({
      submission: {
        id: 'received',
        name: payload.name,
        status: 'pending',
      },
      potentialMatches: [],
    })
  }

  const insertRow = {
    ...payload,
    submitted_by: signedIn ? signedIn.user.id : null,
    submitted_as_guest: !signedIn,
    submitter_email: signedIn ? null : payload.submitter_email,
    status: 'pending' as const,
  }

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

  let inserted: Record<string, unknown> | null = null
  let error: { message?: string } | null = null

  if (signedIn) {
    const result = await signedIn.supabase
      .from('experience_submissions')
      .insert(insertRow)
      .select(PUBLIC_SUBMISSION_COLUMNS)
      .single()
    inserted = (result.data as Record<string, unknown> | null) ?? null
    error = result.error
    if (error && /source_url|submitter_email|submitted_as_guest|schema cache|column/i.test(error.message || '')) {
      const { source_url: _source, submitter_email: _email, submitted_as_guest: _guest, ...legacyRow } =
        insertRow
      const retry = await signedIn.supabase
        .from('experience_submissions')
        .insert(legacyRow)
        .select(PUBLIC_SUBMISSION_COLUMNS)
        .single()
      inserted = (retry.data as Record<string, unknown> | null) ?? null
      error = retry.error
    }
  } else {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: "Couldn't save your suggestion right now. Try again shortly." },
        { status: 500 }
      )
    }
    try {
      const admin = getAdminSupabase()
      const result = await admin
        .from('experience_submissions')
        .insert(insertRow)
        .select(PUBLIC_SUBMISSION_COLUMNS)
        .single()
      inserted = (result.data as Record<string, unknown> | null) ?? null
      error = result.error
      if (error && /source_url|submitter_email|submitted_as_guest|schema cache|column/i.test(error.message || '')) {
        const { source_url: _source, submitter_email: _email, submitted_as_guest: _guest, ...legacyRow } =
          insertRow
        const retry = await admin
          .from('experience_submissions')
          .insert(legacyRow)
          .select(PUBLIC_SUBMISSION_COLUMNS)
          .single()
        inserted = (retry.data as Record<string, unknown> | null) ?? null
        error = retry.error
      }
    } catch (guestErr) {
      console.error('[submissions] guest insert error:', guestErr)
      return NextResponse.json(
        { error: "Couldn't save your suggestion right now. Try again shortly." },
        { status: 500 }
      )
    }
  }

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
        submission_id: inserted!.id,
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
    submission: toPublicSubmissionView(inserted),
    potentialMatches: matchResult.candidates.slice(0, 3).map((c) => ({
      name: c.name,
      slug: c.slug,
      whereLabel: c.whereLabel,
      relation: c.relation,
    })),
  })
}
