import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import {
  findCanonicalExperienceMatches,
  type ExperienceMatchQuery,
} from '@/lib/experiences/matching'
import { rateLimit } from '@/lib/rate-limit'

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
 */
export async function POST(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth

  const limited = rateLimit(`exp-match:${auth.user.id}`, {
    limit: 120,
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
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
}
