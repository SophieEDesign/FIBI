import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { isExperienceCategory } from '@/lib/discover/types'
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
  const q = (sp.get('q') ?? '').trim()

  const admin = getAdminSupabase()
  let query = admin
    .from('experiences')
    .select('*')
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

  return NextResponse.json({ experiences: rows })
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
