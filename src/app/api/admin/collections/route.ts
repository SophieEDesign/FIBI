import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { hasFiniteCoords } from '@/lib/board-place-coords'
import { BOARD_PHOTO_CREDITS, boardImagePath, editorialPlaceImageKey } from '@/lib/board-photo-credits'
import { EDITORIAL_COLLECTIONS, isPastEditorialEvent } from '@/lib/experiences/editorial-collections'
import { deriveLocationStatus } from '@/lib/location-status'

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
 * - seedAll: create/update every editorial collection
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
    .select('id, slug, name, region, city, country, country_code, category, tags, start_date, end_date, schedule_type, summary, official_url, latitude, longitude, formatted_address, google_place_id')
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

  const boardImageUrl = (ownerId: string, key: string) =>
    admin.storage.from('screenshots').getPublicUrl(boardImagePath(ownerId, key)).data.publicUrl

  const results: Array<Record<string, unknown>> = []

  for (const def of defs) {
    const members = expRows.filter((e) => {
      if (isPastEditorialEvent(e)) return false
      return def.matches({
        slug: e.slug,
        region: e.region,
        city: e.city,
        country_code: e.country_code,
        category: e.category,
        tags: e.tags,
        start_date: e.start_date,
        end_date: e.end_date,
        schedule_type: e.schedule_type,
      })
    })

    const { data: existing } = await admin
      .from('itineraries')
      .select('id, public_slug, user_id')
      .eq('public_slug', def.slug)
      .maybeSingle()

    let itineraryId = existing?.id as string | undefined
    const ownerId = (existing?.user_id as string | undefined) || auth.userId
    const coverKey = `heroes/${def.slug}`

    const mediaByExperience = new Map<string, string>()
    if (members.length > 0) {
      const { data: mediaRows } = await admin
        .from('experience_media')
        .select('experience_id, image_url')
        .in('experience_id', members.map((m) => m.id))
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: true })
      for (const row of mediaRows || []) {
        if (!mediaByExperience.has(row.experience_id)) mediaByExperience.set(row.experience_id, row.image_url)
      }
    }

    const thumbnailFor = (experienceId: string, experienceSlug: string): string | null => {
      const media = mediaByExperience.get(experienceId)
      if (media) return media
      const key = editorialPlaceImageKey(experienceSlug)
      return key?.startsWith('maps/') ? boardImageUrl(ownerId, key) : null
    }

    if (!itineraryId) {
      const { data: created, error: createErr } = await admin
        .from('itineraries')
        .insert({
          user_id: auth.userId,
          name: def.name,
          public_slug: def.slug,
          public_description: def.description,
          cover_image_url: BOARD_PHOTO_CREDITS[coverKey] ? boardImageUrl(ownerId, coverKey) : null,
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
      .select('id, experience_id, latitude, longitude, place_id, formatted_address')
      .eq('itinerary_id', itineraryId)

    const previousCoords = new Map(
      (existingItems || [])
        .filter((i) => i.experience_id && hasFiniteCoords(i))
        .map((i) => [i.experience_id as string, i])
    )

    const toRemove = (existingItems || []).filter((i) => i.experience_id).map((i) => i.id)
    if (toRemove.length > 0) {
      await admin.from('saved_items').delete().in('id', toRemove)
    }

    let added = 0
    for (const member of members) {
      const url = member.official_url || `https://fibi.world/discover/${member.slug}`
      const previous = hasFiniteCoords(member) ? undefined : previousCoords.get(member.id)
      const location = previous
        ? {
            latitude: previous.latitude,
            longitude: previous.longitude,
            place_id: previous.place_id || member.google_place_id,
            formatted_address: member.formatted_address || previous.formatted_address,
          }
        : {
            latitude: member.latitude,
            longitude: member.longitude,
            place_id: member.google_place_id,
            formatted_address: member.formatted_address,
          }
      const { error: itemErr } = await admin.from('saved_items').insert({
        user_id: auth.userId,
        itinerary_id: itineraryId,
        url,
        platform: 'Web',
        title: member.name,
        description: member.summary,
        thumbnail_url: thumbnailFor(member.id, member.slug),
        category: member.category,
        status: 'saved',
        event_start_date: member.start_date,
        event_end_date: member.end_date,
        experience_id: member.id,
        experience_match_status: 'linked',
        location_city: member.city,
        location_country: member.country,
        ...location,
        location_status: deriveLocationStatus({
          ...location,
          location_city: member.city,
          location_country: member.country,
        }),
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
