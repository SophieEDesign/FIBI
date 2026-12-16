import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { isExperienceCategory } from '@/lib/discover/types'
import { assessContentReadiness } from '@/lib/experiences/content-readiness'
import { normalizeOfficialUrl } from '@/lib/experiences/normalize-url'
import { slugify } from '@/lib/slugify'

export const dynamic = 'force-dynamic'

const VALID_TYPES = new Set([
  'place',
  'venue',
  'event',
  'series',
  'stay',
  'activity',
  'destination',
])

const VALID_STATUSES = new Set(['draft', 'pending_review', 'published', 'archived'])
const VALID_PRICE_STATUS = new Set(['free', 'exact', 'estimated', 'unknown'])

/**
 * GET: list canonical experiences for Admin Content Management.
 * POST: create a new draft canonical experience.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const sp = request.nextUrl.searchParams
  const status = sp.get('status')
  const category = sp.get('category')
  const featured = sp.get('featured')
  const stalePrice = sp.get('stale_price') === 'true'
  const originSource = sp.get('origin_source')
  const priceStatus = sp.get('price_status')
  const missing = sp.get('missing') // image | price | dates | coords | booking | readiness
  const q = (sp.get('q') ?? '').trim()

  const admin = getAdminSupabase()
  let query = admin
    .from('experiences')
    .select('*, experience_media(id)')
    .order('updated_at', { ascending: false })
    .limit(300)

  if (status && VALID_STATUSES.has(status)) {
    query = query.eq('status', status)
  }
  if (category && isExperienceCategory(category)) {
    query = query.eq('category', category)
  }
  if (featured === 'true') {
    query = query.eq('featured', true)
  }
  if (
    originSource &&
    ['editorial', 'catalogue_seed', 'community', 'provider', 'catalogue_import'].includes(originSource)
  ) {
    query = query.eq('origin_source', originSource)
  }
  if (priceStatus && VALID_PRICE_STATUS.has(priceStatus)) {
    query = query.eq('price_status', priceStatus)
  }
  if (q) {
    const safe = q.replace(/[%_,]/g, '')
    if (safe) {
      query = query.or(`name.ilike.%${safe}%,slug.ilike.%${safe}%,where_label.ilike.%${safe}%`)
    }
  }

  const { data, error } = await query
  if (error) {
    console.error('Admin experiences list error:', error)
    return NextResponse.json({ error: 'Failed to load experiences.' }, { status: 500 })
  }

  let rows = data || []
  if (stalePrice) {
    const cutoffMs = Date.now() - 90 * 24 * 60 * 60 * 1000
    rows = rows.filter((r: { price_verified_at?: string | null }) => {
      if (!r.price_verified_at) return true
      const ts = new Date(r.price_verified_at).getTime()
      return Number.isNaN(ts) || ts < cutoffMs
    })
  }

  if (missing === 'image') {
    rows = rows.filter(
      (r: { experience_media?: unknown[] }) =>
        !Array.isArray(r.experience_media) || r.experience_media.length === 0
    )
  } else if (missing === 'price') {
    rows = rows.filter(
      (r: { price_status?: string; adult_ticket_pence?: number | null }) =>
        r.price_status === 'unknown' || r.adult_ticket_pence == null
    )
  } else if (missing === 'dates') {
    rows = rows.filter(
      (r: { schedule_type?: string; start_date?: string | null }) =>
        (r.schedule_type === 'fixed' || r.schedule_type === 'recurring') && !r.start_date
    )
  } else if (missing === 'coords') {
    rows = rows.filter(
      (r: { latitude?: number | null; longitude?: number | null }) =>
        r.latitude == null || r.longitude == null
    )
  } else if (missing === 'booking') {
    rows = rows.filter(
      (r: { booking_url?: string | null; official_url?: string | null }) =>
        !r.booking_url && !r.official_url
    )
  } else if (missing === 'readiness') {
    rows = rows.filter((r) => {
      const media = (r as { experience_media?: unknown[] }).experience_media
      const readiness = assessContentReadiness({
        ...(r as Record<string, unknown>),
        hasLicensedMedia: Array.isArray(media) && media.length > 0,
      })
      return !readiness.ready
    })
  }

  const experiences = rows.map((r) => {
    const media = (r as { experience_media?: unknown[] }).experience_media
    const readiness = assessContentReadiness({
      ...(r as Record<string, unknown>),
      hasLicensedMedia: Array.isArray(media) && media.length > 0,
    })
    const { experience_media: _media, ...rest } = r as Record<string, unknown> & {
      experience_media?: unknown[]
    }
    return { ...rest, readiness }
  })

  const readinessSummary = {
    ready: experiences.filter((e) => e.readiness?.ready).length,
    needs_work: experiences.filter((e) => !e.readiness?.ready).length,
  }

  return NextResponse.json({ experiences, readiness_summary: readinessSummary })
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const body = await request.json().catch(() => ({}))
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name) {
    return NextResponse.json({ error: 'Experience name is required.' }, { status: 400 })
  }

  const category =
    typeof body.category === 'string' && isExperienceCategory(body.category)
      ? body.category
      : 'day_out'

  const experienceType =
    typeof body.experience_type === 'string' && VALID_TYPES.has(body.experience_type)
      ? body.experience_type
      : 'place'

  const admin = getAdminSupabase()
  let slug =
    typeof body.slug === 'string' && body.slug.trim()
      ? slugify(body.slug.trim())
      : slugify(name)
  if (!slug) slug = `experience-${Date.now().toString(36)}`

  const { data: clash } = await admin
    .from('experiences')
    .select('id')
    .eq('slug', slug)
    .maybeSingle()
  if (clash) {
    slug = `${slug}-${Date.now().toString(36).slice(-4)}`
  }

  const officialUrl =
    typeof body.official_url === 'string' && body.official_url.trim()
      ? body.official_url.trim()
      : null

  const { data, error } = await admin
    .from('experiences')
    .insert({
      name,
      slug,
      category,
      experience_type: experienceType,
      venue_experience_id:
        typeof body.venue_experience_id === 'string' && body.venue_experience_id.trim()
          ? body.venue_experience_id.trim()
          : null,
      summary: typeof body.summary === 'string' ? body.summary.trim() || null : null,
      where_label: typeof body.where_label === 'string' ? body.where_label.trim() || null : null,
      official_url: officialUrl,
      normalized_official_url: normalizeOfficialUrl(officialUrl),
      status: 'draft',
      origin_source: 'editorial',
      price_status: 'estimated',
      price_source: 'editorial',
    })
    .select('*')
    .single()

  if (error || !data) {
    console.error('Admin create experience error:', error)
    return NextResponse.json({ error: 'Failed to create experience.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.create',
    targetType: 'experience',
    targetId: data.id,
    meta: { slug: data.slug, name: data.name },
  })

  return NextResponse.json({ experience: data }, { status: 201 })
}
