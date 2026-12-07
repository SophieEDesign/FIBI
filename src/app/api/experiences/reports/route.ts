import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { isUuid } from '@/lib/experiences/repository'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import type { ExperienceReportReason, ExperienceReportTargetType } from '@/types/database'

export const dynamic = 'force-dynamic'

const VALID_TARGET_TYPES = new Set<ExperienceReportTargetType>(['experience', 'board'])
const VALID_REASONS = new Set<ExperienceReportReason>([
  'outdated_price',
  'closed_or_cancelled',
  'wrong_location',
  'duplicate',
  'licensing_or_attribution',
  'inappropriate',
  'other',
])

/**
 * POST /api/experiences/reports — report outdated details or suggest a correction
 * on a published experience or public board.
 */
export async function POST(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth
  const { user, supabase } = auth

  if (isAnonymousUser(user)) {
    return NextResponse.json(
      { error: 'Sign in to suggest a correction or report an issue.' },
      { status: 403 }
    )
  }

  const rl = rateLimit(`exp-report:${user.id}:${clientIp(request)}`, {
    limit: 15,
    windowMs: 60 * 60 * 1000,
  })
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many reports right now. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    )
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const targetType = body.target_type as ExperienceReportTargetType
  const targetId = typeof body.target_id === 'string' ? body.target_id.trim() : ''
  const reason = body.reason as ExperienceReportReason

  if (!VALID_TARGET_TYPES.has(targetType)) {
    return NextResponse.json({ error: 'Invalid report target.' }, { status: 400 })
  }
  if (!isUuid(targetId)) {
    return NextResponse.json({ error: 'Invalid target identifier.' }, { status: 400 })
  }
  if (!VALID_REASONS.has(reason)) {
    return NextResponse.json({ error: 'Choose a reason for this report.' }, { status: 400 })
  }

  const details =
    typeof body.details === 'string' && body.details.trim()
      ? body.details.trim().slice(0, 1500)
      : null

  let suggestedSourceUrl: string | null = null
  if (typeof body.suggested_source_url === 'string' && body.suggested_source_url.trim()) {
    try {
      const parsed = new URL(body.suggested_source_url.trim())
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        suggestedSourceUrl = parsed.toString().slice(0, 1000)
      }
    } catch {
      return NextResponse.json(
        { error: 'Enter a valid website address for the source link.' },
        { status: 400 }
      )
    }
  }

  const { data, error } = await supabase
    .from('experience_reports')
    .insert({
      reporter_id: user.id,
      target_type: targetType,
      target_id: targetId,
      reason,
      details,
      suggested_source_url: suggestedSourceUrl,
      status: 'open',
    })
    .select('id, status, created_at')
    .single()

  if (error || !data) {
    console.error('[reports] insert error:', error)
    return NextResponse.json(
      { error: "Couldn't send that right now. Try again shortly." },
      { status: 500 }
    )
  }

  return NextResponse.json({ report: data })
}
