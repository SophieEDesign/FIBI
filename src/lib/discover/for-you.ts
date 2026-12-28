/**
 * Loads a person's saves, trips, travel profile and taste picks for For you.
 * Ranking itself lives in the pure taste module.
 */

import { listPublishedCatalogueItems } from '@/lib/experiences/repository'
import { listPublishedGuides } from '@/lib/travel-guides'
import type { GuideCard } from '@/lib/travel-guides-shared'
import type { CatalogueItem } from '@/lib/discover/types'
import {
  buildTasteProfile,
  isPersonalised,
  rankBoards,
  rankExperiences,
  rankGuides,
  readTastePreferences,
  type Ranked,
  type ReasonKind,
  type TasteChipId,
  type TasteProfile,
  type TasteSave,
  type TasteTrip,
} from '@/lib/discover/taste'
import type { ApprovedDirectoryBoard } from '@/types/database'
import type { SupabaseClient } from '@supabase/supabase-js'

const SAVE_COLUMNS =
  'experience_id, experience_kind, category, title, place_name, location_city, location_country, formatted_address, liked, visited, planned, itinerary_id, url, official_url, is_example'
const BASIC_SAVE_COLUMNS =
  'category, title, place_name, location_city, location_country, formatted_address, liked, visited, planned, itinerary_id, url'
const SAVE_LIMIT = 200

export function columnMissing(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && (error.code === '42703' || /column .* does not exist|schema cache/i.test(error.message ?? '')))
}

export interface ForYouPick {
  item: CatalogueItem
  reason: string | null
  reasonKind: ReasonKind | null
}

export interface ForYouFeed {
  personalised: boolean
  items: CatalogueItem[]
  picks: ForYouPick[]
  reason: string
  boards: Ranked<ApprovedDirectoryBoard>[]
  guides: Ranked<GuideCard>[]
  chips: TasteChipId[]
  /** False until the taste preferences column exists. */
  tasteAvailable: boolean
  hasHome: boolean
}

export interface LoadedTaste {
  taste: TasteProfile
  tasteAvailable: boolean
  hasHome: boolean
}

async function loadSaves(supabase: SupabaseClient, userId: string): Promise<TasteSave[]> {
  const full = await supabase
    .from('saved_items')
    .select(SAVE_COLUMNS)
    .eq('user_id', userId)
    .eq('is_example', false)
    .order('created_at', { ascending: false })
    .limit(SAVE_LIMIT)
  if (!full.error) return (full.data ?? []) as TasteSave[]
  if (!columnMissing(full.error)) return []
  const basic = await supabase
    .from('saved_items')
    .select(BASIC_SAVE_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(SAVE_LIMIT)
  return (basic.data ?? []) as TasteSave[]
}

async function loadTrips(supabase: SupabaseClient, userId: string): Promise<TasteTrip[]> {
  const { data, error } = await supabase
    .from('itineraries')
    .select('id, name, is_example')
    .eq('user_id', userId)
    .eq('is_example', false)
    .order('created_at', { ascending: false })
    .limit(20)
  return error ? [] : ((data ?? []) as TasteTrip[])
}

async function loadProfile(supabase: SupabaseClient, userId: string) {
  const withTaste = await supabase
    .from('profiles')
    .select('taste_preferences, signup_guide_id')
    .eq('id', userId)
    .maybeSingle()
  if (!withTaste.error) {
    const row = withTaste.data as { taste_preferences?: unknown; signup_guide_id?: string | null } | null
    return {
      chips: readTastePreferences(row?.taste_preferences),
      signupGuideId: row?.signup_guide_id ?? null,
      available: Boolean(row),
    }
  }
  if (!columnMissing(withTaste.error)) return { chips: [] as TasteChipId[], signupGuideId: null, available: false }
  const basic = await supabase.from('profiles').select('signup_guide_id').eq('id', userId).maybeSingle()
  const row = basic.data as { signup_guide_id?: string | null } | null
  return { chips: [] as TasteChipId[], signupGuideId: row?.signup_guide_id ?? null, available: false }
}

export async function loadTasteProfile(
  supabase: SupabaseClient,
  userId: string,
  context: { catalogue: CatalogueItem[]; boards: ApprovedDirectoryBoard[]; guides: GuideCard[] }
): Promise<LoadedTaste> {
  const [saves, trips, homeRes, profile] = await Promise.all([
    loadSaves(supabase, userId),
    loadTrips(supabase, userId),
    supabase
      .from('travel_profiles')
      .select('origin_town, child_ages')
      .eq('user_id', userId)
      .eq('is_default', true)
      .maybeSingle(),
    loadProfile(supabase, userId),
  ])

  let exclusions: TasteSave[] = []
  if (saves.length >= SAVE_LIMIT) {
    const older = await supabase
      .from('saved_items')
      .select('experience_id, title, url, official_url')
      .eq('user_id', userId)
      .eq('is_example', false)
      .order('created_at', { ascending: false })
      .range(SAVE_LIMIT, 1999)
    if (!older.error) exclusions = (older.data ?? []) as TasteSave[]
  }

  const home = (homeRes.error ? null : homeRes.data) as
    | { origin_town?: string | null; child_ages?: number[] | null }
    | null
  const signupGuide = profile.signupGuideId
    ? context.guides.find((g) => g.id === profile.signupGuideId) ?? null
    : null

  const taste = buildTasteProfile({
    saves,
    exclusions,
    trips,
    home,
    chips: profile.chips,
    signupGuide,
    catalogue: context.catalogue,
    boards: context.boards,
  })
  return { taste, tasteAvailable: profile.available, hasHome: Boolean(home) }
}

export async function buildForYouFeed(
  supabase: SupabaseClient,
  userId: string,
  boards: ApprovedDirectoryBoard[] = [],
  now: Date = new Date()
): Promise<ForYouFeed> {
  const [catalogue, guides] = await Promise.all([
    listPublishedCatalogueItems(),
    listPublishedGuides({ limit: 60 }).catch(() => [] as GuideCard[]),
  ])
  const { taste, tasteAvailable, hasHome } = await loadTasteProfile(supabase, userId, { catalogue, boards, guides })
  const base = { chips: taste.chips, tasteAvailable, hasHome }

  if (!isPersonalised(taste)) {
    return {
      ...base,
      personalised: false,
      items: [],
      picks: [],
      reason: '',
      boards: boards.map((board) => ({ item: board, score: 0, reason: null, reasonKind: null })),
      guides: [],
    }
  }

  const picks = rankExperiences(catalogue, taste, now).map(({ item, reason, reasonKind }) => ({
    item,
    reason,
    reasonKind,
  }))
  const onlyChips = taste.signalCount === taste.chips.length

  return {
    ...base,
    personalised: true,
    items: picks.map((p) => p.item),
    picks,
    reason: onlyChips
      ? 'Chosen from the things you said you love.'
      : 'Chosen from what you have saved and where you are planning.',
    boards: rankBoards(boards, taste),
    guides: rankGuides(guides, taste),
  }
}
