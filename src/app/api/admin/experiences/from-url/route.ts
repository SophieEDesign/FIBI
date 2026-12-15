import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { isExperienceCategory } from '@/lib/discover/types'
import { normalizeOfficialUrl } from '@/lib/experiences/normalize-url'
import { mapLegacyCategory } from '@/lib/ai-enrich/types'
import { slugify } from '@/lib/slugify'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/experiences/from-url
 * Paste an official URL → fetch metadata + AI suggestions → create an unpublished draft.
 * Never auto-publishes. Admin must review and publish.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const body = await request.json().catch(() => ({}))
  const rawUrl = typeof body.url === 'string' ? body.url.trim() : ''
  if (!rawUrl) {
    return NextResponse.json({ error: 'URL is required.' }, { status: 400 })
  }

  let officialUrl: string
  try {
    officialUrl = normalizeOfficialUrl(rawUrl) || new URL(rawUrl).toString()
  } catch {
    return NextResponse.json({ error: 'That URL does not look valid.' }, { status: 400 })
  }

  const origin = request.nextUrl.origin
  const cookie = request.headers.get('cookie') || ''

  let meta: {
    title?: string | null
    description?: string | null
    domain?: string | null
    image?: string | null
    scrapedContent?: string | null
  } = {}
  try {
    const metaRes = await fetch(`${origin}/api/metadata`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify({ url: officialUrl }),
      cache: 'no-store',
    })
    if (metaRes.ok) meta = await metaRes.json()
  } catch {
    // Metadata is optional; continue with URL alone.
  }

  let enrich: {
    suggestedTitle?: string | null
    suggestedPlaceName?: string | null
    suggestedCity?: string | null
    suggestedCountry?: string | null
    suggestedCategory?: string | null
    suggestedDescription?: string | null
    suggestedPricePence?: number | null
    suggestedPriceSourceUrl?: string | null
    suggestedPriceNote?: string | null
    places?: unknown[]
    confidence?: Record<string, string>
  } = {}
  try {
    const enrichRes = await fetch(`${origin}/api/ai-enrich`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify({
        url: officialUrl,
        title: meta.title ?? null,
        description: meta.description ?? null,
        domain: meta.domain ?? null,
        platform: null,
        scrapedContent: meta.scrapedContent || meta.description || null,
        multiPlace: false,
      }),
      cache: 'no-store',
    })
    if (enrichRes.ok) enrich = await enrichRes.json()
  } catch {
    // Enrichment is optional.
  }

  const mapped = mapLegacyCategory(enrich.suggestedCategory ?? null)
  const category =
    mapped && isExperienceCategory(String(mapped))
      ? mapped
      : mapped === 'Food'
        ? 'restaurant'
        : mapped === 'Stay'
          ? 'weekend_break'
          : mapped === 'Activity'
            ? 'activity'
            : 'day_out'

  const name =
    (enrich.suggestedTitle || meta.title || enrich.suggestedPlaceName || 'Untitled experience').slice(0, 120)

  const whereParts = [enrich.suggestedCity, enrich.suggestedCountry].filter(Boolean)
  const whereLabel = whereParts.length ? whereParts.join(', ') : null

  const admin = getAdminSupabase()

  // Duplicate hints by official URL or similar name
  const { data: urlMatches } = await admin
    .from('experiences')
    .select('id, name, slug, status, official_url')
    .ilike('official_url', `%${new URL(officialUrl).hostname}%`)
    .limit(5)

  const { data: nameMatches } = await admin
    .from('experiences')
    .select('id, name, slug, status, official_url')
    .ilike('name', `%${name.slice(0, 40).replace(/%/g, '')}%`)
    .limit(5)

  const duplicates = [...(urlMatches || []), ...(nameMatches || [])].filter(
    (row, index, arr) => arr.findIndex((r) => r.id === row.id) === index
  )

  let slug = slugify(name) || `experience-${Date.now().toString(36)}`
  const { data: clash } = await admin.from('experiences').select('id').eq('slug', slug).maybeSingle()
  if (clash) slug = `${slug}-${Date.now().toString(36).slice(-4)}`

  const insert: Record<string, unknown> = {
    name,
    slug,
    status: 'draft',
    category,
    experience_type: 'place',
    official_url: officialUrl,
    summary: (enrich.suggestedDescription || meta.description || '').slice(0, 280) || null,
    description: enrich.suggestedDescription || meta.description || null,
    where_label: whereLabel,
    city: enrich.suggestedCity || null,
    country: enrich.suggestedCountry || null,
    featured: false,
  }

  if (typeof enrich.suggestedPricePence === 'number' && enrich.suggestedPriceSourceUrl) {
    insert.adult_ticket_pence = enrich.suggestedPricePence
    insert.price_source = 'official_site'
    insert.price_source_url = enrich.suggestedPriceSourceUrl
    insert.price_status = 'estimated'
    insert.pricing_notes = enrich.suggestedPriceNote || 'Suggested from URL — verify before publish'
  }

  const { data, error } = await admin.from('experiences').insert(insert).select('*').single()
  if (error || !data) {
    console.error('[from-url] create failed', error)
    return NextResponse.json({ error: 'Could not create draft.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.from_url_draft',
    targetType: 'experience',
    targetId: data.id,
    meta: { officialUrl, duplicates: duplicates.length },
  })

  return NextResponse.json({
    experience: data,
    suggestions: enrich,
    metadata: meta,
    potentialDuplicates: duplicates,
    published: false,
  })
}
