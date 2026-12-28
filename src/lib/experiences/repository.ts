import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'
import { CATALOGUE, getCatalogueItem } from '@/lib/discover/catalogue'
import type { CatalogueItem } from '@/lib/discover/types'
import {
  mapExperienceRowToCatalogueItem,
  mapExperienceToBaselinePricing,
  type CanonicalExperienceCostBaseline,
} from '@/lib/experiences/mappers'
import type {
  ApprovedDirectoryBoard,
  Experience,
  ExperienceMedia,
  ExperienceOccurrence,
} from '@/types/database'

/** Explicit public column projection. Never selects user IDs or internal moderation data. */
const BASE_PUBLIC_EXPERIENCE_COLUMNS = [
  'id',
  'slug',
  'venue_experience_id',
  'name',
  'summary',
  'description',
  'category',
  'experience_type',
  'featured',
  'where_label',
  'venue_name',
  'formatted_address',
  'city',
  'region',
  'country',
  'country_code',
  'latitude',
  'longitude',
  'road_estimate_reliable',
  'google_place_id',
  'schedule_type',
  'start_date',
  'end_date',
  'recurrence_note',
  'recurring_months',
  'default_nights',
  'supported_transport',
  'official_url',
  'normalized_official_url',
  'booking_url',
  'currency',
  'adult_ticket_pence',
  'child_ticket_pence',
  'age_free_under',
  'age_adult_from',
  'parking_pence',
  'food_per_person_day_pence',
  'stay_per_night_pence',
  'extra_spend_pence',
  'extra_unknown',
  'price_note',
  'price_status',
  'price_source',
  'price_source_url',
  'price_verified_at',
  'status',
  'origin_source',
  'source_attribution',
  'has_affiliate_link',
  'affiliate_disclosure_label',
  'accommodation_type',
  'facilities',
  'family_friendly',
  'adults_only',
  'pets_allowed',
  'max_occupancy',
  'min_nights',
  'seasonal_availability',
  'breakfast_included',
  'breakfast_note',
  'additional_fees',
  'accessibility_note',
  'rate_basis',
  'published_at',
  'created_at',
  'updated_at',
].join(', ')

/** Tags arrive with migration 084. Older databases are read without them. */
export const PUBLIC_EXPERIENCE_COLUMNS = `${BASE_PUBLIC_EXPERIENCE_COLUMNS}, tags`

function tagsColumnMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  const msg = error.message || ''
  return (error.code === '42703' || /column .* does not exist|schema cache/i.test(msg)) && /\btags\b/i.test(msg)
}

/** Run a public experiences select, retrying without `tags` when that column is absent. */
export async function selectPublicExperiences<R extends { error: { code?: string; message?: string } | null }>(
  run: (columns: string) => PromiseLike<R>
): Promise<R> {
  const first = await run(PUBLIC_EXPERIENCE_COLUMNS)
  if (tagsColumnMissing(first.error)) return run(BASE_PUBLIC_EXPERIENCE_COLUMNS)
  return first
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isUuid(value: string): boolean {
  return UUID_RE.test(value)
}

export function isMissingDirectoryTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  if (error.code === '42P01' || error.code === 'PGRST205' || error.code === '42703') return true
  const msg = error.message || ''
  return /relation .*experiences.* does not exist|could not find the table|schema cache/i.test(msg)
}

/**
 * Stateless public Supabase client using the anon key only (no user session cookies).
 * Ensures public directory queries can never access private user rows.
 */
export function createPublicDirectoryClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function resolveActiveAffiliateGoHref(
  experienceId: string,
  occurrenceId: string | null
): Promise<{ href: string; disclosureText: string | null } | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) return null
  try {
    const admin = createSupabaseClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    let query = admin
      .from('experience_affiliate_links')
      .select('id, occurrence_id, disclosure_text')
      .eq('experience_id', experienceId)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(5)

    const { data, error } = await query
    if (error || !data || data.length === 0) return null
    const exactOccurrence = occurrenceId
      ? data.find((r) => r.occurrence_id === occurrenceId)
      : null
    const chosen = exactOccurrence ?? data.find((r) => r.occurrence_id == null) ?? data[0]
    if (!chosen) return null
    return {
      href: `/api/go/${chosen.id}`,
      disclosureText: typeof chosen.disclosure_text === 'string' ? chosen.disclosure_text.trim() || null : null,
    }
  } catch {
    return null
  }
}

/**
 * Load all published canonical experiences for Discover, falling back to static CATALOGUE
 * when Supabase env vars or migration 065 are absent.
 */
export async function listPublishedCatalogueItems(
  client?: SupabaseClient | null
): Promise<CatalogueItem[]> {
  const supabase = client ?? createPublicDirectoryClient()
  if (!supabase) return CATALOGUE

  try {
    const { data: rows, error } = await selectPublicExperiences((columns) =>
      supabase
        .from('experiences')
        .select(columns)
        .eq('status', 'published')
        .order('featured', { ascending: false })
        .order('published_at', { ascending: false })
    )

    if (isMissingDirectoryTableError(error)) return CATALOGUE
    if (error || !rows || rows.length === 0) return CATALOGUE

    const experiences = rows as unknown as Experience[]
    const ids = experiences.map((e) => e.id)

    const [mediaRes, occRes] = await Promise.all([
      supabase
        .from('experience_media')
        .select('*')
        .in('experience_id', ids)
        .order('display_order', { ascending: true }),
      supabase
        .from('experience_occurrences')
        .select('*')
        .in('experience_id', ids)
        .neq('status', 'cancelled')
        .order('start_date', { ascending: true }),
    ])

    const mediaByExp = new Map<string, ExperienceMedia[]>()
    for (const m of (mediaRes.data ?? []) as ExperienceMedia[]) {
      const list = mediaByExp.get(m.experience_id) ?? []
      list.push(m)
      mediaByExp.set(m.experience_id, list)
    }

    const occByExp = new Map<string, ExperienceOccurrence[]>()
    for (const o of (occRes.data ?? []) as ExperienceOccurrence[]) {
      const list = occByExp.get(o.experience_id) ?? []
      list.push(o)
      occByExp.set(o.experience_id, list)
    }

    return experiences.map((exp) =>
      mapExperienceRowToCatalogueItem(exp, {
        media: mediaByExp.get(exp.id) ?? [],
        occurrences: occByExp.get(exp.id) ?? [],
      })
    )
  } catch {
    return CATALOGUE
  }
}

export interface ExperienceLookupResult {
  item: CatalogueItem
  canonicalSlug: string
  matchedByUuid: boolean
  venueItem?: { id: string; slug: string; name: string } | null
  venueChildEvents?: Array<{ id: string; slug: string; name: string; startDate: string | null }>
}

/**
 * Load a single published canonical experience by slug (or UUID) for /discover/[id],
 * falling back to static CATALOGUE if migration 065 is not applied yet.
 */
export async function getPublishedExperienceDetail(
  slugOrId: string,
  options?: { occurrenceId?: string | null; client?: SupabaseClient | null }
): Promise<ExperienceLookupResult | null> {
  const supabase = options?.client ?? createPublicDirectoryClient()
  if (!supabase) {
    const fallback = getCatalogueItem(slugOrId)
    return fallback
      ? { item: fallback, canonicalSlug: fallback.id, matchedByUuid: false }
      : null
  }

  try {
    const byUuid = isUuid(slugOrId)
    const { data: row, error } = await selectPublicExperiences((columns) => {
      const query = supabase
        .from('experiences')
        .select(columns)
        .eq('status', 'published')
      return byUuid
        ? query.eq('id', slugOrId).maybeSingle()
        : query.eq('slug', slugOrId).maybeSingle()
    })

    if (isMissingDirectoryTableError(error)) {
      const fallback = getCatalogueItem(slugOrId)
      return fallback
        ? { item: fallback, canonicalSlug: fallback.id, matchedByUuid: false }
        : null
    }

    if (error || !row) {
      const fallback = getCatalogueItem(slugOrId)
      return fallback
        ? { item: fallback, canonicalSlug: fallback.id, matchedByUuid: false }
        : null
    }

    const exp = row as unknown as Experience

    const [mediaRes, occRes, venueRes, childEventsRes] = await Promise.all([
      supabase
        .from('experience_media')
        .select('*')
        .eq('experience_id', exp.id)
        .order('display_order', { ascending: true }),
      supabase
        .from('experience_occurrences')
        .select('*')
        .eq('experience_id', exp.id)
        .order('start_date', { ascending: true }),
      exp.venue_experience_id
        ? supabase
            .from('experiences')
            .select('id, slug, name')
            .eq('id', exp.venue_experience_id)
            .eq('status', 'published')
            .maybeSingle()
        : Promise.resolve({ data: null }),
      exp.experience_type === 'venue' || exp.experience_type === 'place'
        ? supabase
            .from('experiences')
            .select('id, slug, name, start_date')
            .eq('venue_experience_id', exp.id)
            .eq('status', 'published')
            .order('start_date', { ascending: true })
            .limit(12)
        : Promise.resolve({ data: null }),
    ])

    const occurrences = (occRes.data ?? []) as ExperienceOccurrence[]
    const selectedOccurrence = options?.occurrenceId
      ? occurrences.find((o) => o.id === options.occurrenceId) ?? null
      : null

    const affiliate = exp.has_affiliate_link
      ? await resolveActiveAffiliateGoHref(exp.id, selectedOccurrence?.id ?? null)
      : null

    const item = mapExperienceRowToCatalogueItem(exp, {
      media: (mediaRes.data ?? []) as ExperienceMedia[],
      occurrences,
      selectedOccurrence,
      affiliateGoHref: affiliate?.href ?? null,
    })
    if (affiliate?.disclosureText) item.affiliateDisclosureLabel = affiliate.disclosureText

    const venueItem = venueRes.data
      ? {
          id: String(venueRes.data.id),
          slug: String(venueRes.data.slug),
          name: String(venueRes.data.name),
        }
      : null

    const venueChildEvents = Array.isArray(childEventsRes.data)
      ? childEventsRes.data.map((child) => ({
          id: String(child.id),
          slug: String(child.slug),
          name: String(child.name),
          startDate: child.start_date ? String(child.start_date) : null,
        }))
      : []

    return {
      item,
      canonicalSlug: exp.slug,
      matchedByUuid: byUuid,
      venueItem,
      venueChildEvents,
    }
  } catch {
    const fallback = getCatalogueItem(slugOrId)
    return fallback
      ? { item: fallback, canonicalSlug: fallback.id, matchedByUuid: false }
      : null
  }
}

/**
 * Fetch public baseline pricing for a canonical experience (client or server safe via anon RLS).
 */
export async function fetchCanonicalBaselineForSavedItem(
  supabase: SupabaseClient,
  experienceId: string | null | undefined,
  occurrenceId?: string | null
): Promise<CanonicalExperienceCostBaseline | null> {
  if (!experienceId) return null
  try {
    const { data: expRow, error } = await selectPublicExperiences((columns) =>
      supabase
        .from('experiences')
        .select(columns)
        .eq('id', experienceId)
        .eq('status', 'published')
        .maybeSingle()
    )

    if (error || !expRow) return null
    const exp = expRow as unknown as Experience

    let occurrence: ExperienceOccurrence | null = null
    if (occurrenceId) {
      const { data: occRow } = await supabase
        .from('experience_occurrences')
        .select('*')
        .eq('id', occurrenceId)
        .eq('experience_id', experienceId)
        .maybeSingle()
      if (occRow) occurrence = occRow as ExperienceOccurrence
    }

    return mapExperienceToBaselinePricing(exp, occurrence)
  } catch {
    return null
  }
}

/** Public baseline pricing for several published experiences, by UUID or slug. */
export async function fetchCanonicalBaselines(
  idsOrSlugs: string[],
  client?: SupabaseClient | null
): Promise<Map<string, CanonicalExperienceCostBaseline>> {
  const out = new Map<string, CanonicalExperienceCostBaseline>()
  const keys = [...new Set(idsOrSlugs.filter(Boolean))]
  if (keys.length === 0) return out
  const supabase = client ?? createPublicDirectoryClient()
  if (!supabase) return out

  const ids = keys.filter(isUuid)
  const slugs = keys.filter((k) => !isUuid(k))
  const load = async (column: 'id' | 'slug', values: string[]) => {
    if (values.length === 0) return
    try {
      const { data, error } = await selectPublicExperiences((columns) =>
        supabase.from('experiences').select(columns).eq('status', 'published').in(column, values)
      )
      if (error || !data) return
      for (const row of data as unknown as Experience[]) {
        out.set(String(row[column]), mapExperienceToBaselinePricing(row))
      }
    } catch {
      // Directory prices are optional. The estimate still works without them.
    }
  }
  await Promise.all([load('id', ids), load('slug', slugs)])
  return out
}

export async function listPublishedExperienceSlugs(
  client?: SupabaseClient | null
): Promise<Array<{ slug: string; updated_at: string }>> {
  const supabase = client ?? createPublicDirectoryClient()
  if (!supabase) {
    return CATALOGUE.map((c) => ({ slug: c.id, updated_at: new Date().toISOString() }))
  }
  try {
    const { data, error } = await supabase
      .from('experiences')
      .select('slug, updated_at')
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(1000)

    if (isMissingDirectoryTableError(error) || !data || data.length === 0) {
      return CATALOGUE.map((c) => ({ slug: c.id, updated_at: new Date().toISOString() }))
    }

    return data.map((row) => ({
      slug: String(row.slug),
      updated_at: String(row.updated_at || new Date().toISOString()),
    }))
  } catch {
    return CATALOGUE.map((c) => ({ slug: c.id, updated_at: new Date().toISOString() }))
  }
}

/**
 * Opt-in public credit for a community-suggested place ("Suggested by Sophie").
 * Goes through a SECURITY DEFINER RPC that returns only the display name, never a user id.
 */
export async function getPublishedSuggestedByCredit(
  experienceId: string | null | undefined,
  client?: SupabaseClient | null
): Promise<string | null> {
  if (!experienceId) return null
  const supabase = client ?? createPublicDirectoryClient()
  if (!supabase) return null
  try {
    const { data, error } = await supabase.rpc('get_experience_suggested_by', {
      experience_id_param: experienceId,
    })
    if (error || typeof data !== 'string' || !data.trim()) return null
    return data.trim()
  } catch {
    return null
  }
}

export async function listApprovedDirectoryBoards(
  client?: SupabaseClient | null
): Promise<ApprovedDirectoryBoard[]> {
  const supabase = client ?? createPublicDirectoryClient()
  if (!supabase) return []
  try {
    const { data, error } = await supabase.rpc('list_approved_directory_boards')
    if (error || !Array.isArray(data)) return []
    return data.map((row: Record<string, unknown>) => ({
      id: String(row.id),
      name: String(row.name || 'Collection'),
      public_description: typeof row.public_description === 'string' ? row.public_description : null,
      cover_image_url: typeof row.cover_image_url === 'string' ? row.cover_image_url : null,
      published_at: String(row.published_at || new Date().toISOString()),
      public_slug: String(row.public_slug),
      author_name: String(row.author_name || 'Traveller'),
      place_count: Number(row.place_count ?? 0),
      directory_featured: Boolean(row.directory_featured),
      primary_city: typeof row.primary_city === 'string' ? row.primary_city : null,
    }))
  } catch {
    return []
  }
}
