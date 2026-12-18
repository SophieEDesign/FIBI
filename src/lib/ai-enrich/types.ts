import type { ExperienceCategory } from '@/lib/discover/types'

export type ConfidenceLevel = 'high' | 'medium' | 'low'

export const LEGACY_CATEGORIES = ['Food', 'Stay', 'Nature', 'Activity', 'City', 'Beach', 'Other'] as const
export type LegacyCategory = (typeof LEGACY_CATEGORIES)[number]

export const DIRECTORY_CATEGORIES: ExperienceCategory[] = [
  'day_out',
  'attraction',
  'restaurant',
  'activity',
  'event',
  'festival',
  'concert',
  'sport',
  'weekend_break',
  'holiday',
  'places_to_stay',
  'experience',
]

export interface EnrichPlaceCandidate {
  title: string | null
  placeName: string | null
  city: string | null
  country: string | null
  category: ExperienceCategory | LegacyCategory | null
  description: string | null
  officialUrl: string | null
  eventStart: string | null
  eventEnd: string | null
  recurrenceNote: string | null
  pricePence: number | null
  priceSourceUrl: string | null
  priceNote: string | null
  confidence: {
    title: ConfidenceLevel
    location: ConfidenceLevel
    category: ConfidenceLevel
    dates: ConfidenceLevel
    pricing: ConfidenceLevel
  }
}

export interface AIEnrichmentRequest {
  url: string
  title: string | null
  description: string | null
  domain: string | null
  platform: string | null
  scrapedContent: string | null
  /** When true, ask the model for multiple places from one source. */
  multiPlace?: boolean
}

/** Backward-compatible response plus extended fields. */
export interface AIEnrichmentResponse {
  suggestedTitle: string | null
  suggestedPlaceName: string | null
  suggestedCity: string | null
  suggestedCountry: string | null
  suggestedCategory: string | null
  suggestedDescription: string | null
  suggestedOfficialUrl: string | null
  suggestedEventStart: string | null
  suggestedEventEnd: string | null
  suggestedPricePence: number | null
  suggestedPriceSourceUrl: string | null
  suggestedPriceNote: string | null
  confidence: {
    title: ConfidenceLevel
    location: ConfidenceLevel
    category: ConfidenceLevel
    dates?: ConfidenceLevel
    pricing?: ConfidenceLevel
  }
  /** Multiple experiences extracted from one source (video / article). */
  places: EnrichPlaceCandidate[]
  error?: string
}

export function emptyEnrichment(error?: string): AIEnrichmentResponse {
  return {
    suggestedTitle: null,
    suggestedPlaceName: null,
    suggestedCity: null,
    suggestedCountry: null,
    suggestedCategory: null,
    suggestedDescription: null,
    suggestedOfficialUrl: null,
    suggestedEventStart: null,
    suggestedEventEnd: null,
    suggestedPricePence: null,
    suggestedPriceSourceUrl: null,
    suggestedPriceNote: null,
    confidence: {
      title: 'low',
      location: 'low',
      category: 'low',
      dates: 'low',
      pricing: 'low',
    },
    places: [],
    ...(error ? { error } : {}),
  }
}

export function mapLegacyCategory(value: string | null): LegacyCategory | ExperienceCategory | null {
  if (!value) return null
  if ((LEGACY_CATEGORIES as readonly string[]).includes(value)) return value as LegacyCategory
  if ((DIRECTORY_CATEGORIES as string[]).includes(value)) return value as ExperienceCategory
  const lower = value.toLowerCase().replace(/\s+/g, '_')
  const aliases: Record<string, ExperienceCategory | LegacyCategory> = {
    food: 'Food',
    stay: 'Stay',
    nature: 'Nature',
    activity: 'Activity',
    city: 'City',
    beach: 'Beach',
    other: 'Other',
    restaurant: 'restaurant',
    day_out: 'day_out',
    days_out: 'day_out',
    attraction: 'attraction',
    event: 'event',
    festival: 'festival',
    concert: 'concert',
    sport: 'sport',
    weekend_break: 'weekend_break',
    getaway: 'weekend_break',
    holiday: 'holiday',
    places_to_stay: 'places_to_stay',
    place_to_stay: 'places_to_stay',
    accommodation: 'places_to_stay',
    hotel: 'places_to_stay',
    experience: 'experience',
  }
  return aliases[lower] ?? null
}
