import type { SupabaseClient } from '@supabase/supabase-js'
import { addGuestSave, getGuestSaves } from '@/lib/guest-saves'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { savedExperienceKind } from '@/lib/saved-items/experience-kind'
import { toRequestBody } from '@/lib/costing/form'
import type { CostEstimate, CostEstimateInput } from '@/lib/costing/types'
import type { CatalogueItem, ExperienceCategory } from '@/lib/discover/types'

/** Existing FIBI categories are kept. New experience types map onto them. */
const LEGACY_CATEGORY: Record<ExperienceCategory, string> = {
  day_out: 'Nature',
  attraction: 'Activity',
  restaurant: 'Food',
  activity: 'Activity',
  event: 'Activity',
  festival: 'Activity',
  concert: 'Activity',
  sport: 'Activity',
  weekend_break: 'City',
  holiday: 'Stay',
  experience: 'Activity',
  places_to_stay: 'Stay',
}

export function legacyCategory(category: ExperienceCategory): string {
  return LEGACY_CATEGORY[category]
}

export function savedRowFromItem(item: CatalogueItem, userId: string) {
  return {
    user_id: userId,
    url: item.officialUrl,
    platform: 'Web',
    title: item.title,
    description: item.summary,
    thumbnail_url: item.media?.[0]?.image_url ?? null,
    screenshot_url: null,
    notes: item.priceNote,
    location_country: item.where === 'France' ? 'France' : 'United Kingdom',
    location_city: item.where,
    place_name: item.venueName || item.title,
    place_id: null,
    latitude: item.lat,
    longitude: item.lng,
    formatted_address: item.where,
    category: legacyCategory(item.category),
    liked: false,
    visited: false,
    planned: false,
    location_status: 'resolved' as const,
  }
}

export type SaveOutcome =
  | { kind: 'saved'; savedItemId: string; scenarioNote: string | null }
  | { kind: 'guest' }
  | { kind: 'already' }
  | { kind: 'error'; message: string }

async function resolveCanonicalExperienceId(
  supabase: SupabaseClient,
  item: CatalogueItem
): Promise<string | null> {
  if (item.experienceId) return item.experienceId
  try {
    const { data, error } = await supabase
      .from('experiences')
      .select('id')
      .eq('slug', item.slug || item.id)
      .eq('status', 'published')
      .maybeSingle()
    if (error || !data?.id) return null
    return String(data.id)
  } catch {
    return null
  }
}

/**
 * Save a catalogue experience. Guests keep it on this device until they sign up.
 * Signed-in people get a saved_items row linked to the canonical experience when migration 065 is present.
 */
export async function saveCatalogueItem(
  supabase: SupabaseClient,
  item: CatalogueItem,
  estimate?: { input: CostEstimateInput; result: CostEstimate }
): Promise<SaveOutcome> {
  const { data } = await supabase.auth.getUser()
  const user = data.user
  const resolvedExperienceId = await resolveCanonicalExperienceId(supabase, item)

  if (!user || isAnonymousUser(user)) {
    const alreadyGuest = getGuestSaves().some((s) =>
      resolvedExperienceId && s.experience_id
        ? s.experience_id === resolvedExperienceId &&
          (s.experience_occurrence_id ?? null) === (item.occurrenceId ?? null)
        : s.url === item.officialUrl && s.title === item.title
    )
    if (alreadyGuest) return { kind: 'already' }

    const row = savedRowFromItem(item, 'guest')
    addGuestSave({
      url: row.url,
      platform: row.platform,
      title: row.title,
      description: row.description,
      thumbnail_url: row.thumbnail_url,
      notes: row.notes,
      location_country: row.location_country,
      location_city: row.location_city,
      place_name: row.place_name,
      place_id: null,
      latitude: row.latitude,
      longitude: row.longitude,
      formatted_address: row.formatted_address,
      category: row.category,
      location_status: 'resolved',
      experience_kind: savedExperienceKind(item.category),
      official_url: item.officialUrl,
      venue_name: item.venueName || item.title,
      pricing_notes: item.priceNote,
      schedule_type: item.schedule.type,
      event_start_date: item.schedule.type === 'fixed' ? item.schedule.start : null,
      event_end_date: item.schedule.type === 'fixed' ? item.schedule.end : null,
      recurrence_note: item.schedule.type === 'recurring' ? item.schedule.note : null,
      experience_id: resolvedExperienceId,
      experience_occurrence_id: item.occurrenceId ?? null,
    })
    return { kind: 'guest' }
  }

  const columnMissing = (error: { code?: string; message: string } | null) =>
    Boolean(error && (error.code === '42703' || /column .* does not exist|schema cache/i.test(error.message)))

  if (resolvedExperienceId) {
    let dupQuery = supabase
      .from('saved_items')
      .select('id')
      .eq('user_id', user.id)
      .eq('experience_id', resolvedExperienceId)

    dupQuery = item.occurrenceId
      ? dupQuery.eq('experience_occurrence_id', item.occurrenceId)
      : dupQuery.is('experience_occurrence_id', null)

    const dupByExp = await dupQuery.maybeSingle()
    if (!columnMissing(dupByExp.error) && dupByExp.data?.id) {
      return { kind: 'already' }
    }
  } else {
    const existing = await supabase
      .from('saved_items')
      .select('id')
      .eq('user_id', user.id)
      .eq('url', item.officialUrl)
      .eq('title', item.title)
      .maybeSingle()
    if (existing.data?.id) return { kind: 'already' }
  }

  const base = savedRowFromItem(item, user.id)
  const withExperience = {
    ...base,
    experience_kind: savedExperienceKind(item.category),
    official_url: item.officialUrl,
    venue_name: item.venueName || item.title,
    location_confirmed: true,
    pricing_notes: item.priceNote,
  }

  const withSchedule = {
    ...withExperience,
    schedule_type: item.schedule.type,
    event_start_date: item.schedule.type === 'fixed' ? item.schedule.start : null,
    event_end_date: item.schedule.type === 'fixed' ? item.schedule.end : null,
    recurrence_note: item.schedule.type === 'recurring' ? item.schedule.note : null,
  }

  const withCanonical = {
    ...withSchedule,
    experience_id: resolvedExperienceId,
    experience_occurrence_id: item.occurrenceId ?? null,
    experience_match_status: resolvedExperienceId ? ('linked' as const) : null,
  }

  // Newer columns arrive across migrations 063, 064, and 065. Step down cleanly so saving always works.
  let inserted = await supabase.from('saved_items').insert(withCanonical).select('id').single()
  if (columnMissing(inserted.error)) {
    inserted = await supabase.from('saved_items').insert(withSchedule).select('id').single()
  }
  if (columnMissing(inserted.error)) {
    inserted = await supabase.from('saved_items').insert(withExperience).select('id').single()
  }
  if (columnMissing(inserted.error)) {
    inserted = await supabase.from('saved_items').insert(base).select('id').single()
  }
  if (inserted.error || !inserted.data) {
    return { kind: 'error', message: "That didn't work. Try again." }
  }

  let scenarioNote: string | null = null
  if (estimate) {
    try {
      const response = await fetch('/api/costs/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...toRequestBody(estimate.input), savedItemId: inserted.data.id, save: true }),
      })
      const body = await response.json().catch(() => ({}))
      if (response.ok && body.scenarioId) scenarioNote = 'Estimate saved with it.'
      else if (body.warning) scenarioNote = body.warning
    } catch {
      scenarioNote = null
    }
  }
  return { kind: 'saved', savedItemId: inserted.data.id, scenarioNote }
}
