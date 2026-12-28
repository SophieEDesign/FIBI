import type { SupabaseClient } from '@supabase/supabase-js'
import { isSocialPlatformUrl, normalizeOfficialUrl } from '@/lib/experiences/normalize-url'
import {
  createPublicDirectoryClient,
  isMissingDirectoryTableError,
  selectPublicExperiences,
} from '@/lib/experiences/repository'
import type {
  Experience,
  ExperienceExternalId,
  ExperienceOccurrence,
  ExternalIdProvider,
} from '@/types/database'

export interface ExperienceMatchQuery {
  name?: string | null
  venueName?: string | null
  city?: string | null
  country?: string | null
  latitude?: number | null
  longitude?: number | null
  googlePlaceId?: string | null
  externalIds?: Array<{ provider: ExternalIdProvider; externalId: string }>
  /** Original link (may be a social post URL or website URL). */
  url?: string | null
  /** Explicit official website URL if known. */
  officialUrl?: string | null
  scheduleType?: 'permanent' | 'fixed' | 'recurring' | null
  startDate?: string | null
  endDate?: string | null
  occurrenceKey?: string | null
  category?: string | null
}

export interface ExperienceCandidateRecord {
  experience: Experience
  occurrences?: ExperienceOccurrence[]
  externalIds?: ExperienceExternalId[]
}

export type MatchRelation =
  | 'exact_experience'
  | 'exact_occurrence'
  | 'new_occurrence_of_experience'
  | 'event_at_venue'
  | 'candidate_duplicate'

export interface ScoredExperienceMatch {
  experienceId: string
  slug: string
  name: string
  whereLabel: string | null
  occurrenceId: string | null
  venueExperienceId: string | null
  confidenceScore: number
  relation: MatchRelation
  reasons: string[]
}

export interface ExperienceMatchDecision {
  decision: 'auto_link' | 'manual_review' | 'no_match'
  topMatch: ScoredExperienceMatch | null
  candidates: ScoredExperienceMatch[]
}

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'at',
  'in',
  'on',
  'of',
  'to',
  'for',
  'with',
  'day',
  'visit',
  'trip',
])

const EVENT_CATEGORIES = new Set(['event', 'concert', 'festival', 'sport'])

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const R = 6_371_000
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)))
}

function tokenizeName(raw: string | null | undefined): string[] {
  if (!raw) return []
  return raw
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t))
}

function charTrigrams(text: string): Set<string> {
  const clean = `  ${text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()} `
  const out = new Set<string>()
  if (clean.trim().length === 0) return out
  for (let i = 0; i <= clean.length - 3; i++) {
    out.add(clean.slice(i, i + 3))
  }
  return out
}

export function nameSimilarity(a: string | null | undefined, b: string | null | undefined): number {
  if (!a || !b) return 0
  const normA = a.trim().toLowerCase()
  const normB = b.trim().toLowerCase()
  if (!normA || !normB) return 0
  if (normA === normB) return 1

  const tokensA = new Set(tokenizeName(normA))
  const tokensB = new Set(tokenizeName(normB))
  let tokenScore = 0
  if (tokensA.size > 0 && tokensB.size > 0) {
    let intersection = 0
    tokensA.forEach((t) => {
      if (tokensB.has(t)) intersection += 1
    })
    const union = new Set([...tokensA, ...tokensB]).size
    tokenScore = union > 0 ? intersection / union : 0
  }

  const triA = charTrigrams(normA)
  const triB = charTrigrams(normB)
  let triScore = 0
  if (triA.size > 0 && triB.size > 0) {
    let inter = 0
    triA.forEach((t) => {
      if (triB.has(t)) inter += 1
    })
    triScore = (2 * inter) / (triA.size + triB.size)
  }

  return Math.max(tokenScore, triScore, tokenScore * 0.6 + triScore * 0.4)
}

function datesOverlap(
  aStart: string | null | undefined,
  aEnd: string | null | undefined,
  bStart: string | null | undefined,
  bEnd: string | null | undefined
): boolean {
  if (!aStart || !bStart) return false
  const s1 = aStart
  const e1 = aEnd || aStart
  const s2 = bStart
  const e2 = bEnd || bStart
  return s1 <= e2 && s2 <= e1
}

function isIncomingDatedEvent(input: ExperienceMatchQuery): boolean {
  if (input.scheduleType === 'fixed') return true
  if (input.startDate) return true
  if (input.occurrenceKey) return true
  if (input.category && EVENT_CATEGORIES.has(input.category)) return true
  return false
}

/**
 * Pure multi-signal matcher.
 * Evaluates external IDs, normalised official URLs, name/location similarity, coordinate proximity,
 * and event occurrence dates while strictly preventing separate events at one venue from merging.
 */
export function scoreExperienceCandidates(
  input: ExperienceMatchQuery,
  records: ExperienceCandidateRecord[]
): ExperienceMatchDecision {
  const effectiveOfficialUrl =
    normalizeOfficialUrl(input.officialUrl) ??
    (!isSocialPlatformUrl(input.url) ? normalizeOfficialUrl(input.url) : null)

  // Count how many candidate experiences share the same normalized URL (e.g. regional tourism boards)
  const urlFrequency = new Map<string, number>()
  for (const rec of records) {
    const u = rec.experience.normalized_official_url || normalizeOfficialUrl(rec.experience.official_url)
    if (u) urlFrequency.set(u, (urlFrequency.get(u) ?? 0) + 1)
  }

  const incomingDatedEvent = isIncomingDatedEvent(input)
  const incomingIds = new Map<string, string>()
  if (input.googlePlaceId?.trim()) {
    incomingIds.set(`google_places:${input.googlePlaceId.trim()}`, input.googlePlaceId.trim())
  }
  for (const ext of input.externalIds ?? []) {
    if (ext.externalId?.trim()) {
      incomingIds.set(`${ext.provider}:${ext.externalId.trim()}`, ext.externalId.trim())
    }
  }

  const scored: ScoredExperienceMatch[] = []

  for (const rec of records) {
    const exp = rec.experience
    const occurrences = rec.occurrences ?? []
    const extIds = rec.externalIds ?? []

    const reasons: string[] = []
    let score = 0
    let relation: MatchRelation = 'candidate_duplicate'
    let matchedOccurrenceId: string | null = null
    let matchedVenueExperienceId: string | null = exp.venue_experience_id ?? null

    const titleSim = Math.max(
      nameSimilarity(input.name, exp.name),
      input.venueName ? nameSimilarity(input.venueName, exp.name) * 0.85 : 0
    )
    const strictTitleSim = nameSimilarity(input.name, exp.name)

    const candidateIsVenue = exp.experience_type === 'venue'
    const candidateIsFixedEvent = exp.experience_type === 'event' || exp.schedule_type === 'fixed'

    // 1. Check provider event/occurrence external IDs (non-google_places first)
    let matchedProviderEventId = false
    for (const ext of extIds) {
      if (ext.provider === 'google_places') continue
      if (incomingIds.has(`${ext.provider}:${ext.external_id}`)) {
        matchedProviderEventId = true
        reasons.push(`Exact ${ext.provider} ID match`)
        if (ext.occurrence_id) {
          matchedOccurrenceId = ext.occurrence_id
          relation = 'exact_occurrence'
        } else {
          relation = 'exact_experience'
        }
        score = Math.max(score, 0.98)
      }
    }

    // 2. Check occurrence keys and dates on this candidate
    if (!matchedProviderEventId && occurrences.length > 0 && (input.occurrenceKey || input.startDate)) {
      for (const occ of occurrences) {
        if (input.occurrenceKey && occ.occurrence_key === input.occurrenceKey) {
          matchedOccurrenceId = occ.id
          relation = 'exact_occurrence'
          score = Math.max(score, 0.96)
          reasons.push('Exact event occurrence identifier match')
          break
        }
        if (
          input.startDate &&
          datesOverlap(input.startDate, input.endDate, occ.start_date, occ.end_date) &&
          strictTitleSim >= 0.72
        ) {
          matchedOccurrenceId = occ.id
          relation = 'exact_occurrence'
          score = Math.max(score, 0.93)
          reasons.push('Matching event title and overlapping occurrence dates')
          break
        }
      }
    }

    // 3. Google Place ID check (with strict multi-event venue guard!)
    const candidatePlaceIds = new Set<string>()
    if (exp.google_place_id) candidatePlaceIds.add(exp.google_place_id)
    for (const ext of extIds) {
      if (ext.provider === 'google_places') candidatePlaceIds.add(ext.external_id)
    }
    const placeIdMatches =
      Boolean(input.googlePlaceId) && candidatePlaceIds.has(input.googlePlaceId!.trim())

    if (placeIdMatches) {
      reasons.push('Matching Google Place ID')
      if (candidateIsVenue && (incomingDatedEvent || (input.name && strictTitleSim < 0.55))) {
        // Incoming item is a specific event at a multi-event venue (e.g. concert at The O2):
        // link the venue relationship, NEVER merge the event into the venue!
        relation = 'event_at_venue'
        matchedVenueExperienceId = exp.id
        score = Math.max(score, 0.86)
      } else if (candidateIsFixedEvent && incomingDatedEvent) {
        // Two events sharing a venue's place_id: must match title AND dates!
        const sameDates = datesOverlap(input.startDate, input.endDate, exp.start_date, exp.end_date)
        if (strictTitleSim >= 0.8 && sameDates) {
          relation = 'exact_experience'
          score = Math.max(score, 0.94)
        } else if (strictTitleSim >= 0.82 && input.startDate && exp.start_date && !sameDates) {
          relation = 'new_occurrence_of_experience'
          score = Math.max(score, 0.82)
          reasons.push('Same event name at venue on different dates')
        } else {
          // Different events at the same venue — do NOT merge!
          continue
        }
      } else if (incomingDatedEvent && exp.schedule_type === 'permanent' && strictTitleSim < 0.65) {
        // A dated festival/concert held at a permanent park/castle (e.g. Eden Sessions at Eden Project)
        relation = 'event_at_venue'
        matchedVenueExperienceId = exp.id
        score = Math.max(score, 0.84)
      } else if (!input.name || strictTitleSim >= 0.45 || titleSim >= 0.55) {
        relation = 'exact_experience'
        score = Math.max(score, 0.95)
      } else {
        // Same Google Place ID, very different permanent names (e.g. restaurant inside a museum)
        relation = 'candidate_duplicate'
        score = Math.max(score, 0.76)
      }
    }

    // 4. Normalised Official URL check
    const candUrl = exp.normalized_official_url || normalizeOfficialUrl(exp.official_url)
    if (effectiveOfficialUrl && candUrl && effectiveOfficialUrl === candUrl) {
      const sharedUrlCount = urlFrequency.get(candUrl) ?? 1
      reasons.push('Matching normalised official URL')

      if (candidateIsVenue && incomingDatedEvent && strictTitleSim < 0.65) {
        relation = 'event_at_venue'
        matchedVenueExperienceId = exp.id
        score = Math.max(score, 0.82)
      } else if (candidateIsFixedEvent && incomingDatedEvent) {
        const sameDates = datesOverlap(input.startDate, input.endDate, exp.start_date, exp.end_date)
        if (strictTitleSim >= 0.75 && sameDates) {
          relation = 'exact_experience'
          score = Math.max(score, 0.93)
        } else if (strictTitleSim >= 0.8) {
          relation = 'new_occurrence_of_experience'
          score = Math.max(score, 0.8)
        } else {
          continue
        }
      } else if (sharedUrlCount > 1 && strictTitleSim < 0.75) {
        // Generic tourism URL shared across multiple directory entries (e.g. visitcornwall.com)
        if (relation !== 'exact_experience') relation = 'candidate_duplicate'
        score = Math.max(score, 0.65)
      } else if (!input.name || strictTitleSim >= 0.6) {
        if (relation === 'candidate_duplicate') relation = 'exact_experience'
        score = Math.max(score, 0.93)
      } else {
        score = Math.max(score, 0.74)
      }
    }

    // 5. Coordinate proximity + Name & City similarity
    let distanceM: number | null = null
    if (
      input.latitude != null &&
      input.longitude != null &&
      exp.latitude != null &&
      exp.longitude != null
    ) {
      distanceM = haversineMeters(
        Number(input.latitude),
        Number(input.longitude),
        Number(exp.latitude),
        Number(exp.longitude)
      )
    }

    const cityMatches =
      Boolean(input.city && (exp.city || exp.where_label)) &&
      (input.city!.trim().toLowerCase() === (exp.city || '').trim().toLowerCase() ||
        input.city!.trim().toLowerCase() === (exp.where_label || '').trim().toLowerCase())

    if (distanceM != null && distanceM <= 500) {
      if (candidateIsFixedEvent && incomingDatedEvent && strictTitleSim < 0.5) {
        // Two different events at the same coordinates — never merge!
        continue
      }
      if (candidateIsVenue && incomingDatedEvent && strictTitleSim < 0.6) {
        reasons.push(`Within ${Math.round(distanceM)}m of venue`)
        relation = 'event_at_venue'
        matchedVenueExperienceId = exp.id
        score = Math.max(score, 0.78)
      } else if (distanceM <= 150 && strictTitleSim >= 0.86 && !incomingDatedEvent && !candidateIsFixedEvent) {
        reasons.push(`Within ${Math.round(distanceM)}m and high name match`)
        if (relation === 'candidate_duplicate') relation = 'exact_experience'
        score = Math.max(score, 0.92)
      } else if (strictTitleSim >= 0.55) {
        reasons.push(`Within ${Math.round(distanceM)}m and similar name`)
        score = Math.max(score, distanceM <= 150 ? 0.84 : 0.72)
      }
    } else if (strictTitleSim >= 0.85 && cityMatches) {
      if (candidateIsFixedEvent && incomingDatedEvent) {
        const sameDates = datesOverlap(input.startDate, input.endDate, exp.start_date, exp.end_date)
        if (sameDates) {
          reasons.push('Matching event name, city and dates')
          score = Math.max(score, 0.88)
        } else {
          relation = 'new_occurrence_of_experience'
          reasons.push('Matching event name and city on different dates')
          score = Math.max(score, 0.78)
        }
      } else {
        reasons.push('Strong name and location match')
        score = Math.max(score, 0.83)
      }
    } else if (strictTitleSim >= 0.9 && !input.city && distanceM == null) {
      reasons.push('Very close name match (location unconfirmed)')
      score = Math.max(score, 0.68)
    }

    if (score >= 0.55) {
      scored.push({
        experienceId: exp.id,
        slug: exp.slug,
        name: exp.name,
        whereLabel: exp.where_label ?? exp.city ?? null,
        occurrenceId: matchedOccurrenceId,
        venueExperienceId: matchedVenueExperienceId,
        confidenceScore: Number(score.toFixed(3)),
        relation,
        reasons,
      })
    }
  }

  scored.sort((a, b) => b.confidenceScore - a.confidenceScore)
  const topMatch = scored[0] ?? null

  if (!topMatch) {
    return { decision: 'no_match', topMatch: null, candidates: [] }
  }

  // Uncertain matches, venue-only matches, or ambiguous top-two ties NEVER auto-merge!
  const runnerUp = scored[1]
  const ambiguousTie =
    runnerUp != null &&
    Math.abs(topMatch.confidenceScore - runnerUp.confidenceScore) < 0.04 &&
    topMatch.experienceId !== runnerUp.experienceId

  if (
    !ambiguousTie &&
    topMatch.confidenceScore >= 0.92 &&
    (topMatch.relation === 'exact_experience' || topMatch.relation === 'exact_occurrence')
  ) {
    return {
      decision: 'auto_link',
      topMatch,
      candidates: scored.slice(0, 5),
    }
  }

  return {
    decision: 'manual_review',
    topMatch,
    candidates: scored.slice(0, 5),
  }
}

/**
 * Query published canonical experiences and run multi-signal matching.
 * Safe when migration 065 is not applied yet (returns `no_match`).
 */
export async function findCanonicalExperienceMatches(
  input: ExperienceMatchQuery,
  client?: SupabaseClient | null
): Promise<ExperienceMatchDecision> {
  const supabase = client ?? createPublicDirectoryClient()
  if (!supabase) return { decision: 'no_match', topMatch: null, candidates: [] }

  try {
    const { data: rows, error } = await selectPublicExperiences((columns) =>
      supabase
        .from('experiences')
        .select(columns)
        .eq('status', 'published')
        .limit(500)
    )

    if (isMissingDirectoryTableError(error) || error || !rows || rows.length === 0) {
      return { decision: 'no_match', topMatch: null, candidates: [] }
    }

    const experiences = rows as unknown as Experience[]
    const ids = experiences.map((e) => e.id)

    const [occRes, extRes] = await Promise.all([
      supabase
        .from('experience_occurrences')
        .select('*')
        .in('experience_id', ids)
        .neq('status', 'cancelled'),
      supabase
        .from('experience_external_ids')
        .select('*')
        .in('experience_id', ids),
    ])

    const occByExp = new Map<string, ExperienceOccurrence[]>()
    for (const o of (occRes.data ?? []) as ExperienceOccurrence[]) {
      const list = occByExp.get(o.experience_id) ?? []
      list.push(o)
      occByExp.set(o.experience_id, list)
    }

    const extByExp = new Map<string, ExperienceExternalId[]>()
    for (const x of (extRes.data ?? []) as ExperienceExternalId[]) {
      const list = extByExp.get(x.experience_id) ?? []
      list.push(x)
      extByExp.set(x.experience_id, list)
    }

    const records: ExperienceCandidateRecord[] = experiences.map((experience) => ({
      experience,
      occurrences: occByExp.get(experience.id) ?? [],
      externalIds: extByExp.get(experience.id) ?? [],
    }))

    return scoreExperienceCandidates(input, records)
  } catch {
    return { decision: 'no_match', topMatch: null, candidates: [] }
  }
}
