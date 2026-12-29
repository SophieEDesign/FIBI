import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import {
  findCanonicalExperienceMatches,
  type ExperienceMatchQuery,
} from '@/lib/experiences/matching'
import { toPublicMatchCandidates } from '@/lib/experiences/submissions'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

function optionalText(val: unknown): string | null {
  return typeof val === 'string' && val.trim() ? val.trim().slice(0, 300) : null
}

function optionalNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null
  const n = Number(val)
  return Number.isFinite(n) ? n : null
}

/**
 * Match extracted place/event signals from a user import against published canonical experiences.
 * Never reads or stores private notes, screenshots, or travel profiles.
 * Guests may use this for the public "Already in Discover?" check; they only receive public fields.
 */
export async function POST(request: NextRequest) {
  const auth = await requireUser(request)
  const signedInUser =
    !(auth instanceof NextResponse) && !isAnonymousUser(auth.user) ? auth.user : null

  const limited = signedInUser
    ? rateLimit(`exp-match:${signedInUser.id}`, {
        limit: 120,
        windowMs: 60 * 60 * 1000,
      })
    : rateLimit(`exp-match:guest:${clientIp(request)}`, {
        limit: 40,
        windowMs: 60 * 60 * 1000,
      })
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many checks right now. Try again shortly.' },
      { status: 429 }
    )
  }

  const body = await request.json().catch(() => ({}))
  const scheduleRaw = optionalText(body.scheduleType)
  const scheduleType =
    scheduleRaw === 'permanent' || scheduleRaw === 'fixed' || scheduleRaw === 'recurring'
      ? scheduleRaw
      : null

  const query: ExperienceMatchQuery = {
    name: optionalText(body.name),
    venueName: optionalText(body.venueName),
    city: optionalText(body.city),
    country: optionalText(body.country),
    latitude: optionalNum(body.latitude),
    longitude: optionalNum(body.longitude),
    googlePlaceId: optionalText(body.googlePlaceId),
    url: optionalText(body.url),
    officialUrl: optionalText(body.officialUrl),
    scheduleType,
    startDate: optionalText(body.startDate),
    endDate: optionalText(body.endDate),
    category: optionalText(body.category),
  }

  const result = await findCanonicalExperienceMatches(query)

  if (!signedInUser) {
    return NextResponse.json(
      {
        decision: result.decision,
        candidates: toPublicMatchCandidates(result.candidates),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  }

  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
}
