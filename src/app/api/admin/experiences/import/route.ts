import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import path from 'path'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import {
  mapCatalogueRow,
  namesLikelyDuplicate,
  parseCatalogueCsv,
  type MappedCatalogueExperience,
} from '@/lib/experiences/catalogue-import'
import { buildLocationSearchQuery } from '@/lib/geocode-place'
import { serverGeocodePlaceQuery } from '@/lib/experiences/server-geocode'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

type ExistingRow = {
  id: string
  slug: string
  name: string
  city: string | null
  normalized_official_url: string | null
  status: string
}

function experienceInsertPayload(mapped: MappedCatalogueExperience) {
  return {
    slug: mapped.slug,
    name: mapped.name,
    category: mapped.category,
    experience_type: mapped.experience_type,
    region: mapped.region,
    city: mapped.city,
    country: mapped.country,
    country_code: mapped.country_code,
    where_label: mapped.where_label,
    summary: mapped.summary,
    description: mapped.description,
    tags: mapped.tags,
    suggested_duration: mapped.suggested_duration,
    schedule_type: mapped.schedule_type,
    start_date: mapped.start_date,
    end_date: mapped.end_date,
    recurrence_note: mapped.recurrence_note,
    official_url: mapped.official_url,
    normalized_official_url: mapped.normalized_official_url,
    booking_url: mapped.booking_url,
    currency: mapped.currency,
    adult_ticket_pence: mapped.adult_ticket_pence,
    child_ticket_pence: mapped.child_ticket_pence,
    age_free_under: mapped.age_free_under,
    age_adult_from: mapped.age_adult_from,
    parking_pence: mapped.parking_pence,
    stay_per_night_pence: mapped.stay_per_night_pence,
    default_nights: mapped.default_nights,
    extra_unknown: mapped.extra_unknown,
    price_note: mapped.price_note,
    price_status: mapped.price_status,
    price_source: mapped.price_source,
    price_source_url: mapped.price_source_url,
    image_search_url: mapped.image_search_url,
    image_alt_candidate: mapped.image_alt_candidate,
    accommodation_type: mapped.accommodation_type,
    facilities: mapped.facilities,
    family_friendly: mapped.family_friendly,
    adults_only: mapped.adults_only,
    pets_allowed: mapped.pets_allowed,
    max_occupancy: mapped.max_occupancy,
    min_nights: mapped.min_nights,
    seasonal_availability: mapped.seasonal_availability,
    breakfast_included: mapped.breakfast_included,
    breakfast_note: mapped.breakfast_note,
    additional_fees: mapped.additional_fees,
    accessibility_note: mapped.accessibility_note,
    rate_basis: mapped.rate_basis,
    rate_source_url: mapped.rate_source_url,
    rate_checked_on: mapped.rate_checked_on,
    source_verification: mapped.source_verification,
    image_permission_status: mapped.image_permission_status,
    booking_checks: mapped.booking_checks,
    status: 'draft' as const,
    origin_source: 'catalogue_import' as const,
    source_attribution: mapped.source_attribution,
    featured: false,
  }
}

function findDuplicates(
  mapped: MappedCatalogueExperience,
  existing: ExistingRow[]
): ExistingRow[] {
  const hits: ExistingRow[] = []
  for (const row of existing) {
    if (row.slug === mapped.slug) {
      hits.push(row)
      continue
    }
    if (
      mapped.normalized_official_url &&
      row.normalized_official_url &&
      mapped.normalized_official_url === row.normalized_official_url
    ) {
      hits.push(row)
      continue
    }
    if (namesLikelyDuplicate(mapped.name, row.name)) {
      const cityA = (mapped.city || '').toLowerCase()
      const cityB = (row.city || '').toLowerCase()
      if (!cityA || !cityB || cityA === cityB || cityA.includes(cityB) || cityB.includes(cityA)) {
        hits.push(row)
      }
    }
  }
  return hits.filter((r, i, arr) => arr.findIndex((x) => x.id === r.id) === i)
}

/**
 * POST /api/admin/experiences/import
 * Bulk-import catalogue CSV as drafts. Never publishes.
 *
 * Body JSON:
 * - csvText?: string
 * - useBundledCatalogue?: boolean (reads data/FIBI-experience-catalogue.csv)
 * - useBundledAccommodationCatalogue?: boolean (reads data/FIBI-accommodation-catalogue.csv)
 * - dryRun?: boolean (default false)
 * - limit?: number (default 5; use 0 or null for all after dry-run confirmation)
 * - geocode?: boolean (default true)
 * - skipDuplicateSlugs?: boolean (default true — skip exact slug matches)
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const body = await request.json().catch(() => ({}))
  const dryRun = body.dryRun === true
  const geocode = body.geocode !== false
  const skipDuplicateSlugs = body.skipDuplicateSlugs !== false
  const limitRaw = body.limit
  const limit =
    limitRaw === 0 || limitRaw === null
      ? null
      : typeof limitRaw === 'number' && Number.isFinite(limitRaw) && limitRaw > 0
        ? Math.min(Math.floor(limitRaw), 200)
        : 5

  let csvText = typeof body.csvText === 'string' ? body.csvText : ''
  if (!csvText && body.useBundledAccommodationCatalogue === true) {
    try {
      const filePath = path.join(process.cwd(), 'data', 'FIBI-accommodation-catalogue.csv')
      csvText = await readFile(filePath, 'utf8')
    } catch (err) {
      console.error('[catalogue-import] bundled accommodation CSV missing', err)
      return NextResponse.json(
        { error: 'Bundled accommodation catalogue CSV not found.' },
        { status: 500 }
      )
    }
  }
  if (!csvText && body.useBundledCatalogue === true) {
    try {
      const filePath = path.join(process.cwd(), 'data', 'FIBI-experience-catalogue.csv')
      csvText = await readFile(filePath, 'utf8')
    } catch (err) {
      console.error('[catalogue-import] bundled CSV missing', err)
      return NextResponse.json({ error: 'Bundled catalogue CSV not found.' }, { status: 500 })
    }
  }

  if (!csvText.trim()) {
    return NextResponse.json(
      {
        error:
          'Provide csvText, or set useBundledCatalogue / useBundledAccommodationCatalogue.',
      },
      { status: 400 }
    )
  }

  const rows = parseCatalogueCsv(csvText)
  if (rows.length === 0) {
    return NextResponse.json({ error: 'No catalogue rows found in CSV.' }, { status: 400 })
  }

  const admin = getAdminSupabase()
  const { data: existingData, error: existingErr } = await admin
    .from('experiences')
    .select('id, slug, name, city, normalized_official_url, status')
  if (existingErr) {
    console.error('[catalogue-import] load existing', existingErr)
    return NextResponse.json({ error: 'Failed to load existing experiences.' }, { status: 500 })
  }
  const existing = (existingData || []) as ExistingRow[]

  const toProcess = limit == null ? rows : rows.slice(0, limit)

  const preview: Array<Record<string, unknown>> = []
  const errors: Array<{ slug?: string; error: string }> = []
  let inserted = 0
  let skippedDuplicates = 0
  let matchCandidates = 0

  for (const row of toProcess) {
    const result = mapCatalogueRow(row)
    if (!result.ok) {
      errors.push({ slug: result.slug, error: result.error })
      preview.push({ action: 'error', error: result.error, slug: result.slug })
      continue
    }

    const { mapped } = result
    const dups = findDuplicates(mapped, existing)
    const exactSlug = dups.find((d) => d.slug === mapped.slug)

    if (exactSlug && skipDuplicateSlugs) {
      skippedDuplicates++
      preview.push({
        action: 'skip_duplicate_slug',
        slug: mapped.slug,
        name: mapped.name,
        existingId: exactSlug.id,
        existingStatus: exactSlug.status,
      })
      continue
    }

    const softDups = dups.filter((d) => d.slug !== mapped.slug)

    if (dryRun) {
      preview.push({
        action: 'would_insert',
        slug: mapped.slug,
        name: mapped.name,
        price_status: mapped.price_status,
        adult_ticket_pence: mapped.adult_ticket_pence,
        hasOccurrence: !!mapped.occurrence,
        softDuplicateCount: softDups.length,
        softDuplicates: softDups.map((d) => ({ id: d.id, slug: d.slug, name: d.name })),
      })
      continue
    }

    let latitude: number | null = null
    let longitude: number | null = null
    let google_place_id: string | null = null
    let formatted_address: string | null = null

    if (geocode) {
      const query = buildLocationSearchQuery({
        placeName: mapped.name,
        city: mapped.city,
        country: mapped.country,
      })
      if (query) {
        const geo = await serverGeocodePlaceQuery(query, {
          city: mapped.city,
          country: mapped.country,
        })
        if (geo) {
          latitude = geo.latitude
          longitude = geo.longitude
          google_place_id = geo.place_id
          formatted_address = geo.formatted_address || null
        }
      }
    }

    const insertPayload = {
      ...experienceInsertPayload(mapped),
      latitude,
      longitude,
      google_place_id,
      formatted_address,
    }

    const { data: created, error: insertErr } = await admin
      .from('experiences')
      .insert(insertPayload)
      .select('id, slug, name, status')
      .single()

    if (insertErr || !created) {
      console.error('[catalogue-import] insert', insertErr)
      errors.push({ slug: mapped.slug, error: insertErr?.message || 'Insert failed' })
      preview.push({ action: 'error', slug: mapped.slug, error: insertErr?.message })
      continue
    }

    inserted++
    existing.push({
      id: created.id,
      slug: created.slug,
      name: created.name,
      city: mapped.city,
      normalized_official_url: mapped.normalized_official_url,
      status: created.status,
    })

    if (mapped.occurrence) {
      const { error: occErr } = await admin.from('experience_occurrences').insert({
        experience_id: created.id,
        occurrence_key: mapped.occurrence.occurrence_key,
        label: mapped.occurrence.label,
        start_date: mapped.occurrence.start_date,
        end_date: mapped.occurrence.end_date,
        official_url: mapped.occurrence.official_url,
        booking_url: mapped.occurrence.booking_url,
        status: 'scheduled',
        currency: mapped.currency,
      })
      if (occErr) {
        console.error('[catalogue-import] occurrence', occErr)
        errors.push({ slug: mapped.slug, error: `Occurrence: ${occErr.message}` })
      }
    }

    if (mapped.media_candidate) {
      await admin.from('experience_media_candidates').insert({
        experience_id: created.id,
        ...mapped.media_candidate,
      })
    }

    if (mapped.licensed_media) {
      await admin.from('experience_media').insert({
        experience_id: created.id,
        display_order: 0,
        image_url: mapped.licensed_media.image_url,
        alt_text: mapped.licensed_media.alt_text,
        photographer_name: mapped.licensed_media.photographer_name,
        license_type: mapped.licensed_media.license_type,
        license_url: mapped.licensed_media.license_url,
        source_name: mapped.licensed_media.source_name,
        source_url: mapped.licensed_media.source_url,
      })
    }

    for (const soft of softDups) {
      const { error: matchErr } = await admin.from('experience_match_candidates').insert({
        source_type: 'admin_import',
        source_experience_id: created.id,
        candidate_experience_id: soft.id,
        confidence_score: 0.7,
        suggested_relation: 'uncertain',
        match_reasons: [{ reason: 'name_or_url_similarity', during: 'catalogue_import' }],
        status: 'pending',
      })
      if (!matchErr) matchCandidates++
    }

    preview.push({
      action: 'inserted',
      id: created.id,
      slug: created.slug,
      name: created.name,
      geocoded: latitude != null,
      hasOccurrence: !!mapped.occurrence,
      softDuplicateCount: softDups.length,
    })
  }

  if (!dryRun && inserted > 0) {
    await writeAdminAuditLog(admin, {
      actorId: auth.userId,
      action: 'experience.catalogue_import',
      targetType: 'experience',
      targetId: null,
      meta: { inserted, skippedDuplicates, matchCandidates, limit, errors: errors.length },
    })
  }

  return NextResponse.json({
    dryRun,
    totalRowsInCsv: rows.length,
    processed: toProcess.length,
    inserted,
    skippedDuplicates,
    matchCandidates,
    errors,
    preview,
  })
}
