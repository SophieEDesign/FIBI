/**
 * One-off / ops: import data/FIBI-accommodation-catalogue.csv as draft experiences.
 * Usage: npx tsx --env-file=.env.local scripts/import-accommodation-catalogue.ts
 */
import { readFile } from 'fs/promises'
import path from 'path'
import { createClient } from '@supabase/supabase-js'
import {
  mapCatalogueRow,
  namesLikelyDuplicate,
  parseCatalogueCsv,
  type MappedCatalogueExperience,
} from '../src/lib/experiences/catalogue-import'
import { buildLocationSearchQuery } from '../src/lib/geocode-place'
import { serverGeocodePlaceQuery } from '../src/lib/experiences/server-geocode'

function payload(mapped: MappedCatalogueExperience) {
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

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  }

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const csvPath = path.join(process.cwd(), 'data', 'FIBI-accommodation-catalogue.csv')
  const csvText = await readFile(csvPath, 'utf8')
  const rows = parseCatalogueCsv(csvText)

  const { data: existingData, error: existingErr } = await admin
    .from('experiences')
    .select('id, slug, name, city, normalized_official_url, status')
  if (existingErr) throw existingErr

  type Existing = {
    id: string
    slug: string
    name: string
    city: string | null
    normalized_official_url: string | null
    status: string
  }
  const existing = (existingData || []) as Existing[]

  let inserted = 0
  let skipped = 0
  const errors: string[] = []

  for (const row of rows) {
    const result = mapCatalogueRow(row)
    if (!result.ok) {
      errors.push(`${result.slug || '?'}: ${result.error}`)
      continue
    }
    const { mapped } = result
    const exact = existing.find((e) => e.slug === mapped.slug)
    if (exact) {
      skipped++
      console.log(`skip ${mapped.slug} (exists as ${exact.status})`)
      continue
    }

    let latitude: number | null = null
    let longitude: number | null = null
    let google_place_id: string | null = null
    let formatted_address: string | null = null

    const query = buildLocationSearchQuery({
      placeName: mapped.name,
      city: mapped.city,
      country: mapped.country,
    })
    if (query) {
      try {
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
      } catch (err) {
        console.warn(`geocode failed for ${mapped.slug}`, err)
      }
    }

    const { data: created, error: insertErr } = await admin
      .from('experiences')
      .insert({
        ...payload(mapped),
        latitude,
        longitude,
        google_place_id,
        formatted_address,
      })
      .select('id, slug, status')
      .single()

    if (insertErr || !created) {
      errors.push(`${mapped.slug}: ${insertErr?.message || 'insert failed'}`)
      continue
    }

    if (mapped.media_candidate) {
      await admin.from('experience_media_candidates').insert({
        experience_id: created.id,
        ...mapped.media_candidate,
      })
    }

    for (const other of existing) {
      if (other.slug === mapped.slug) continue
      const sameUrl =
        mapped.normalized_official_url &&
        other.normalized_official_url &&
        mapped.normalized_official_url === other.normalized_official_url
      const sameName = namesLikelyDuplicate(mapped.name, other.name)
      if (!sameUrl && !sameName) continue
      await admin.from('experience_match_candidates').insert({
        source_type: 'admin_import',
        source_experience_id: created.id,
        candidate_experience_id: other.id,
        match_reasons: [{ reason: 'name_or_url_similarity', during: 'accommodation_import' }],
        status: 'pending',
      })
    }

    existing.push({
      id: created.id,
      slug: created.slug,
      name: mapped.name,
      city: mapped.city,
      normalized_official_url: mapped.normalized_official_url,
      status: created.status,
    })
    inserted++
    console.log(`inserted ${created.slug} (${created.status})`)
  }

  console.log(
    JSON.stringify(
      {
        totalRows: rows.length,
        inserted,
        skippedDuplicates: skipped,
        errors,
      },
      null,
      2
    )
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
