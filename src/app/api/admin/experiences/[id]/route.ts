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
const VALID_PRICE_SOURCE = new Set(['editorial', 'official_site', 'community_verified', 'provider'])
const VALID_SCHEDULES = new Set(['permanent', 'fixed', 'recurring'])
const VALID_TRANSPORTS = new Set(['car', 'train', 'coach', 'flight', 'ferry', 'walk_or_local'])
const PLACE_ENTITY_TYPES = new Set(['place', 'venue', 'stay', 'destination'])

function nullableText(val: unknown): string | null {
  return typeof val === 'string' && val.trim() ? val.trim() : null
}

function nullableInt(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null
  const n = Number(val)
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null
}

function nullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null
  const n = Number(val)
  return Number.isFinite(n) ? n : null
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id } = await params
  const admin = getAdminSupabase()

  const { data: experience, error } = await admin
    .from('experiences')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error || !experience) {
    return NextResponse.json({ error: 'Experience not found.' }, { status: 404 })
  }

  const [occRes, mediaRes, candidatesRes, extRes, priceRes, affRes, venuesRes] = await Promise.all([
    admin
      .from('experience_occurrences')
      .select('*')
      .eq('experience_id', id)
      .order('start_date', { ascending: true }),
    admin
      .from('experience_media')
      .select('*')
      .eq('experience_id', id)
      .order('display_order', { ascending: true }),
    admin
      .from('experience_media_candidates')
      .select('*')
      .eq('experience_id', id)
      .order('created_at', { ascending: false }),
    admin
      .from('experience_external_ids')
      .select('*')
      .eq('experience_id', id)
      .order('created_at', { ascending: true }),
    admin
      .from('experience_price_sources')
      .select('*')
      .eq('experience_id', id)
      .order('verified_at', { ascending: false })
      .limit(20),
    admin
      .from('experience_affiliate_links')
      .select('*')
      .eq('experience_id', id)
      .order('created_at', { ascending: false }),
    admin
      .from('experiences')
      .select('id, slug, name, where_label, experience_type')
      .in('experience_type', ['venue', 'place', 'destination'])
      .neq('id', id)
      .order('name', { ascending: true })
      .limit(200),
  ])

  const readiness = assessContentReadiness({
    ...experience,
    hasLicensedMedia: (mediaRes.data ?? []).length > 0,
    hasOccurrence: (occRes.data ?? []).some((o: { status?: string }) => o.status !== 'past'),
  })

  return NextResponse.json({
    experience,
    occurrences: occRes.data ?? [],
    media: mediaRes.data ?? [],
    media_candidates: candidatesRes.data ?? [],
    external_ids: extRes.data ?? [],
    price_sources: priceRes.data ?? [],
    affiliate_links: affRes.data ?? [],
    venues: venuesRes.data ?? [],
    readiness,
  })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const admin = getAdminSupabase()

  const { data: existing } = await admin
    .from('experiences')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (!existing) {
    return NextResponse.json({ error: 'Experience not found.' }, { status: 404 })
  }

  const patch: Record<string, unknown> = {}

  if (typeof body.name === 'string') {
    const trimmed = body.name.trim()
    if (!trimmed) {
      return NextResponse.json({ error: 'Name cannot be empty.' }, { status: 400 })
    }
    patch.name = trimmed
  }

  if (typeof body.slug === 'string' && body.slug.trim()) {
    const cleanSlug = slugify(body.slug.trim())
    if (!cleanSlug) {
      return NextResponse.json({ error: 'Invalid slug.' }, { status: 400 })
    }
    if (cleanSlug !== existing.slug) {
      const { data: clash } = await admin
        .from('experiences')
        .select('id')
        .eq('slug', cleanSlug)
        .neq('id', id)
        .maybeSingle()
      if (clash) {
        return NextResponse.json({ error: 'That slug is already in use.' }, { status: 409 })
      }
      patch.slug = cleanSlug
    }
  }

  if ('venue_experience_id' in body) {
    const vId = nullableText(body.venue_experience_id)
    patch.venue_experience_id = vId && vId !== id ? vId : null
  }

  if ('summary' in body) patch.summary = nullableText(body.summary)
  if ('description' in body) patch.description = nullableText(body.description)
  if (typeof body.category === 'string' && isExperienceCategory(body.category)) {
    patch.category = body.category
  }
  if (typeof body.experience_type === 'string' && VALID_TYPES.has(body.experience_type)) {
    patch.experience_type = body.experience_type
  }
  if ('featured' in body) patch.featured = Boolean(body.featured)
  if ('where_label' in body) patch.where_label = nullableText(body.where_label)
  if ('venue_name' in body) patch.venue_name = nullableText(body.venue_name)
  if ('formatted_address' in body) patch.formatted_address = nullableText(body.formatted_address)
  if ('city' in body) patch.city = nullableText(body.city)
  if ('region' in body) patch.region = nullableText(body.region)
  if ('country' in body) patch.country = nullableText(body.country) || 'United Kingdom'
  if ('country_code' in body) patch.country_code = nullableText(body.country_code) || 'GB'
  if ('latitude' in body) patch.latitude = nullableNumber(body.latitude)
  if ('longitude' in body) patch.longitude = nullableNumber(body.longitude)
  if ('road_estimate_reliable' in body) patch.road_estimate_reliable = Boolean(body.road_estimate_reliable)
  if ('google_place_id' in body) patch.google_place_id = nullableText(body.google_place_id)

  if (typeof body.schedule_type === 'string' && VALID_SCHEDULES.has(body.schedule_type)) {
    patch.schedule_type = body.schedule_type
  }
  if ('start_date' in body) patch.start_date = nullableText(body.start_date)
  if ('end_date' in body) patch.end_date = nullableText(body.end_date)
  if ('recurrence_note' in body) patch.recurrence_note = nullableText(body.recurrence_note)
  if (Array.isArray(body.recurring_months)) {
    patch.recurring_months = body.recurring_months
      .map((m: unknown) => Number(m))
      .filter((m: number) => Number.isInteger(m) && m >= 1 && m <= 12)
  }
  if ('default_nights' in body) patch.default_nights = nullableInt(body.default_nights) ?? 0
  if (Array.isArray(body.supported_transport)) {
    const modes = body.supported_transport.filter(
      (m: unknown) => typeof m === 'string' && VALID_TRANSPORTS.has(m)
    )
    if (modes.length > 0) patch.supported_transport = modes
  }

  if ('official_url' in body) {
    const offUrl = nullableText(body.official_url)
    patch.official_url = offUrl
    patch.normalized_official_url = normalizeOfficialUrl(offUrl)
    // Changing the URL invalidates a previous check.
    if (offUrl !== existing.official_url) {
      patch.official_url_checked_at = null
      patch.official_url_check_status = null
      patch.official_url_check_http_status = null
    }
  }
  if ('booking_url' in body) patch.booking_url = nullableText(body.booking_url)
  if ('official_url_override' in body) {
    patch.official_url_override = Boolean(body.official_url_override)
  }
  if ('start_date' in body || 'end_date' in body || 'schedule_type' in body) {
    // Date edits clear verification so admins re-confirm before publish.
    if (
      ('start_date' in body && nullableText(body.start_date) !== existing.start_date) ||
      ('end_date' in body && nullableText(body.end_date) !== existing.end_date) ||
      (typeof body.schedule_type === 'string' && body.schedule_type !== existing.schedule_type)
    ) {
      patch.dates_verified_at = null
    }
  }

  if ('adult_ticket_pence' in body) patch.adult_ticket_pence = nullableInt(body.adult_ticket_pence)
  if ('child_ticket_pence' in body) patch.child_ticket_pence = nullableInt(body.child_ticket_pence)
  if ('age_free_under' in body) patch.age_free_under = nullableInt(body.age_free_under)
  if ('age_adult_from' in body) patch.age_adult_from = nullableInt(body.age_adult_from)
  if ('parking_pence' in body) patch.parking_pence = nullableInt(body.parking_pence)
  if ('food_per_person_day_pence' in body) {
    patch.food_per_person_day_pence = nullableInt(body.food_per_person_day_pence)
  }
  if ('stay_per_night_pence' in body) {
    patch.stay_per_night_pence = nullableInt(body.stay_per_night_pence)
  }
  if ('extra_spend_pence' in body) patch.extra_spend_pence = nullableInt(body.extra_spend_pence)
  if (Array.isArray(body.extra_unknown)) {
    patch.extra_unknown = body.extra_unknown
      .map((x: unknown) => (typeof x === 'string' ? x.trim() : ''))
      .filter(Boolean)
  }
  if ('price_note' in body) patch.price_note = nullableText(body.price_note)
  if (typeof body.price_status === 'string' && VALID_PRICE_STATUS.has(body.price_status)) {
    patch.price_status = body.price_status
  }
  if ('price_source' in body) {
    patch.price_source =
      typeof body.price_source === 'string' && VALID_PRICE_SOURCE.has(body.price_source)
        ? body.price_source
        : null
  }
  if ('price_source_url' in body) patch.price_source_url = nullableText(body.price_source_url)
  if ('source_attribution' in body) patch.source_attribution = nullableText(body.source_attribution)
  if ('affiliate_disclosure_label' in body) {
    patch.affiliate_disclosure_label = nullableText(body.affiliate_disclosure_label)
  }
  if (Array.isArray(body.tags)) {
    patch.tags = body.tags
      .map((t: unknown) => (typeof t === 'string' ? t.trim().toLowerCase() : ''))
      .filter(Boolean)
  }
  if ('suggested_duration' in body) patch.suggested_duration = nullableText(body.suggested_duration)
  if ('seo_title' in body) patch.seo_title = nullableText(body.seo_title)
  if ('seo_description' in body) patch.seo_description = nullableText(body.seo_description)
  if ('image_search_url' in body) patch.image_search_url = nullableText(body.image_search_url)
  if ('image_alt_candidate' in body) patch.image_alt_candidate = nullableText(body.image_alt_candidate)
  if ('accommodation_type' in body) patch.accommodation_type = nullableText(body.accommodation_type)
  if (Array.isArray(body.facilities)) {
    patch.facilities = body.facilities
      .map((t: unknown) => (typeof t === 'string' ? t.trim().toLowerCase() : ''))
      .filter(Boolean)
  }
  if ('family_friendly' in body) {
    patch.family_friendly = typeof body.family_friendly === 'boolean' ? body.family_friendly : null
  }
  if ('adults_only' in body) {
    patch.adults_only = typeof body.adults_only === 'boolean' ? body.adults_only : null
  }
  if ('pets_allowed' in body) {
    patch.pets_allowed = typeof body.pets_allowed === 'boolean' ? body.pets_allowed : null
  }
  if ('max_occupancy' in body) patch.max_occupancy = nullableInt(body.max_occupancy)
  if ('min_nights' in body) patch.min_nights = nullableInt(body.min_nights)
  if ('seasonal_availability' in body) {
    patch.seasonal_availability = nullableText(body.seasonal_availability)
  }
  if ('breakfast_included' in body) {
    patch.breakfast_included =
      typeof body.breakfast_included === 'boolean' ? body.breakfast_included : null
  }
  if ('breakfast_note' in body) patch.breakfast_note = nullableText(body.breakfast_note)
  if (Array.isArray(body.additional_fees)) {
    patch.additional_fees = body.additional_fees
      .map((t: unknown) => (typeof t === 'string' ? t.trim() : ''))
      .filter(Boolean)
  }
  if ('accessibility_note' in body) patch.accessibility_note = nullableText(body.accessibility_note)
  if ('rate_basis' in body) patch.rate_basis = nullableText(body.rate_basis)
  if ('rate_source_url' in body) patch.rate_source_url = nullableText(body.rate_source_url)
  if ('rate_checked_on' in body) patch.rate_checked_on = nullableText(body.rate_checked_on)
  if ('source_verification' in body) {
    patch.source_verification = nullableText(body.source_verification)
  }
  if ('image_permission_status' in body) {
    patch.image_permission_status = nullableText(body.image_permission_status)
  }
  if ('booking_checks' in body) patch.booking_checks = nullableText(body.booking_checks)
  if (typeof body.status === 'string' && VALID_STATUSES.has(body.status)) {
    patch.status = body.status
  }

  const nextStatus =
    typeof patch.status === 'string' ? patch.status : (existing.status as string)
  const publishing =
    nextStatus === 'published' && existing.status !== 'published'

  if (publishing || (nextStatus === 'published' && body.force_readiness_check === true)) {
    const merged = { ...existing, ...patch }
    const [{ count: mediaCount }, { count: occCount }] = await Promise.all([
      admin
        .from('experience_media')
        .select('id', { count: 'exact', head: true })
        .eq('experience_id', id),
      admin
        .from('experience_occurrences')
        .select('id', { count: 'exact', head: true })
        .eq('experience_id', id)
        .neq('status', 'past'),
    ])
    const readiness = assessContentReadiness({
      ...merged,
      hasLicensedMedia: (mediaCount ?? 0) > 0,
      hasOccurrence: (occCount ?? 0) > 0,
    })
    if (!readiness.ready) {
      return NextResponse.json(
        {
          error: 'Not ready to publish. Fix the missing facts first.',
          readiness,
        },
        { status: 422 }
      )
    }
  }

  const { data: updated, error } = await admin
    .from('experiences')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single()

  if (error || !updated) {
    console.error('Admin update experience error:', error)
    return NextResponse.json({ error: 'Failed to save experience.' }, { status: 500 })
  }

  // Sync google_place_id into experience_external_ids only for permanent place/venue entities
  // so distinct events at the same venue never claim the venue's place_id.
  if (updated.google_place_id && PLACE_ENTITY_TYPES.has(updated.experience_type)) {
    await admin
      .from('experience_external_ids')
      .upsert(
        {
          experience_id: updated.id,
          occurrence_id: null,
          provider: 'google_places',
          external_id: updated.google_place_id,
        },
        { onConflict: 'provider,external_id', ignoreDuplicates: true }
      )
      .then(() => null, () => null)
  }

  const auditAction =
    patch.status === 'published' && existing.status !== 'published'
      ? 'experience.publish'
      : patch.status === 'archived' && existing.status !== 'archived'
        ? 'experience.archive'
        : 'experience.update'

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: auditAction,
    targetType: 'experience',
    targetId: updated.id,
    meta: { slug: updated.slug, status: updated.status },
  })

  return NextResponse.json({ experience: updated })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id } = await params
  const admin = getAdminSupabase()

  const { data: existing } = await admin
    .from('experiences')
    .select('id, slug, status')
    .eq('id', id)
    .maybeSingle()

  if (!existing) {
    return NextResponse.json({ error: 'Experience not found.' }, { status: 404 })
  }

  if (existing.status === 'published') {
    const { error } = await admin
      .from('experiences')
      .update({ status: 'archived' })
      .eq('id', id)
    if (error) {
      return NextResponse.json({ error: 'Failed to archive experience.' }, { status: 500 })
    }
    await writeAdminAuditLog(admin, {
      actorId: auth.userId,
      action: 'experience.archive',
      targetType: 'experience',
      targetId: id,
      meta: { slug: existing.slug },
    })
    return NextResponse.json({ archived: true })
  }

  const { error } = await admin.from('experiences').delete().eq('id', id)
  if (error) {
    return NextResponse.json({ error: 'Failed to delete draft.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.delete',
    targetType: 'experience',
    targetId: id,
    meta: { slug: existing.slug },
  })

  return NextResponse.json({ deleted: true })
}
