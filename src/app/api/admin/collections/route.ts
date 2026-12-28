import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { EDITORIAL_COLLECTIONS } from '@/lib/experiences/editorial-collections'

export const dynamic = 'force-dynamic'

/**
 * GET /api/admin/collections
 * List editorial (admin-owned) directory boards by known collection slugs.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const admin = getAdminSupabase()
  const slugs = EDITORIAL_COLLECTIONS.map((c) => c.slug)
  const { data, error } = await admin
    .from('itineraries')
    .select(
      'id, name, public_slug, public_description, cover_image_url, directory_status, directory_featured, published_at, user_id, created_at'
    )
    .in('public_slug', slugs)
    .order('name', { ascending: true })

  if (error) {
    console.error('[admin/collections] list', error)
    return NextResponse.json({ error: 'Failed to load collections.' }, { status: 500 })
  }

  return NextResponse.json({
    definitions: EDITORIAL_COLLECTIONS.map(({ slug, name, description }) => ({
      slug,
      name,
      description,
    })),
    collections: data || [],
  })
}

/**
 * POST /api/admin/collections
 * Create or re-seed an unlisted editorial collection from catalogue rules.
 *
 * Body: { slug?: string, seedAll?: boolean }
 * - slug: one of EDITORIAL_COLLECTIONS
 * - seedAll: create/update all eight
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const body = await request.json().catch(() => ({}))
  const seedAll = body.seedAll === true
  const slug = typeof body.slug === 'string' ? body.slug.trim() : ''

  const defs = seedAll
    ? EDITORIAL_COLLECTIONS
    : EDITORIAL_COLLECTIONS.filter((d) => d.slug === slug)

  if (defs.length === 0) {
    return NextResponse.json(
      { error: 'Provide a valid collection slug or seedAll: true.' },
      { status: 400 }
    )
  }

  const admin = getAdminSupabase()

  const { data: experiences, error: expErr } = await admin
    .from('experiences')
    .select('id, slug, name, region, city, country, country_code, category, tags, start_date, schedule_type, summary, official_url, latitude, longitude, formatted_address')
    .in('origin_source', ['catalogue_import', 'catalogue_seed', 'editorial'])
    .neq('status', 'archived')

  if (expErr) {
    console.error('[admin/collections] experiences', expErr)
    return NextResponse.json({ error: 'Failed to load experiences.' }, { status: 500 })
  }

  const expRows = (experiences || []).map((e) => ({
    ...e,
    tags: Array.isArray(e.tags) ? e.tags : [],
  }))

  const results: Array<Record<string, unknown>> = []

  for (const def of defs) {
    const members = expRows.filter((e) =>
      def.matches({
        slug: e.slug,
        region: e.region,
        city: e.city,
        country_code: e.country_code,
        category: e.category,
        tags: e.tags,
        start_date: e.start_date,
        schedule_type: e.schedule_type,
      })
    )

    const { data: existing } = await admin
      .from('itineraries')
      .select('id, public_slug')
      .eq('public_slug', def.slug)
      .maybeSingle()

    let itineraryId = existing?.id as string | undefined

    if (!itineraryId) {
      const { data: created, error: createErr } = await admin
        .from('itineraries')
        .insert({
          user_id: auth.userId,
          name: def.name,
          public_slug: def.slug,
          public_description: def.description,
          published_at: new Date().toISOString(),
          directory_status: 'unlisted',
          directory_featured: false,
        })
        .select('id')
        .single()

      if (createErr || !created) {
        console.error('[admin/collections] create', createErr)
        results.push({ slug: def.slug, status: 'error', error: createErr?.message })
        continue
      }
      itineraryId = created.id
    } else {
      await admin
        .from('itineraries')
        .update({
          name: def.name,
          public_description: def.description,
          // Keep unlisted unless already approved
        })
        .eq('id', itineraryId)
    }

    // Clear previous editorial seeds for this board (items linked to experiences only)
    const { data: existingItems } = await admin
      .from('saved_items')
      .select('id, experience_id')
      .eq('itinerary_id', itineraryId)

    const toRemove = (existingItems || []).filter((i) => i.experience_id).map((i) => i.id)
    if (toRemove.length > 0) {
      await admin.from('saved_items').delete().in('id', toRemove)
    }

    let added = 0
    for (const member of members) {
      const url = member.official_url || `https://fibi.world/discover/${member.slug}`
      const { error: itemErr } = await admin.from('saved_items').insert({
        user_id: auth.userId,
        itinerary_id: itineraryId,
        url,
        platform: 'Web',
        title: member.name,
        description: member.summary,
        category: member.category,
        status: 'saved',
        experience_id: member.id,
        experience_match_status: 'linked',
        location_city: member.city,
        location_country: member.country,
        latitude: member.latitude,
        longitude: member.longitude,
        formatted_address: member.formatted_address,
      })
      if (!itemErr) added++
    }

    results.push({
      slug: def.slug,
      itineraryId,
      status: 'ok',
      memberCount: added,
      directory_status: 'unlisted',
    })
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'collections.seed_editorial',
    targetType: 'itinerary',
    targetId: null,
    meta: { results },
  })

  return NextResponse.json({ results })
}
