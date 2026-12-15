import {
  DIRECTORY_CATEGORIES,
  emptyEnrichment,
  LEGACY_CATEGORIES,
  mapLegacyCategory,
  type AIEnrichmentResponse,
  type ConfidenceLevel,
  type EnrichPlaceCandidate,
} from '@/lib/ai-enrich/types'

function asConfidence(value: unknown): ConfidenceLevel {
  return value === 'high' || value === 'medium' || value === 'low' ? value : 'low'
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function asPricePence(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return Math.round(value)
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value)
    if (Number.isFinite(n) && n >= 0) return Math.round(n)
  }
  return null
}

function parsePlace(raw: Record<string, unknown>): EnrichPlaceCandidate {
  const categoryRaw = asString(raw.category) || asString(raw.suggestedCategory)
  return {
    title: asString(raw.title) || asString(raw.suggestedTitle),
    placeName: asString(raw.placeName) || asString(raw.suggestedPlaceName),
    city: asString(raw.city) || asString(raw.suggestedCity),
    country: asString(raw.country) || asString(raw.suggestedCountry),
    category: mapLegacyCategory(categoryRaw),
    description: asString(raw.description) || asString(raw.suggestedDescription),
    officialUrl: asString(raw.officialUrl) || asString(raw.suggestedOfficialUrl),
    eventStart: asString(raw.eventStart) || asString(raw.suggestedEventStart),
    eventEnd: asString(raw.eventEnd) || asString(raw.suggestedEventEnd),
    recurrenceNote: asString(raw.recurrenceNote),
    pricePence: asPricePence(raw.pricePence ?? raw.suggestedPricePence),
    priceSourceUrl: asString(raw.priceSourceUrl) || asString(raw.suggestedPriceSourceUrl),
    priceNote: asString(raw.priceNote) || asString(raw.suggestedPriceNote),
    confidence: {
      title: asConfidence((raw.confidence as { title?: unknown } | undefined)?.title),
      location: asConfidence((raw.confidence as { location?: unknown } | undefined)?.location),
      category: asConfidence((raw.confidence as { category?: unknown } | undefined)?.category),
      dates: asConfidence((raw.confidence as { dates?: unknown } | undefined)?.dates),
      pricing: asConfidence((raw.confidence as { pricing?: unknown } | undefined)?.pricing),
    },
  }
}

/** Never invent prices: drop price fields without a source URL. */
function scrubUnsourcedPrices(place: EnrichPlaceCandidate): EnrichPlaceCandidate {
  if (place.pricePence != null && !place.priceSourceUrl) {
    return {
      ...place,
      pricePence: null,
      priceNote: place.priceNote
        ? `${place.priceNote} (needs source verification)`
        : 'Price mentioned but needs a source before use',
      confidence: { ...place.confidence, pricing: 'low' },
    }
  }
  return place
}

export function sanitizeEnrichmentPayload(raw: unknown): AIEnrichmentResponse {
  if (!raw || typeof raw !== 'object') return emptyEnrichment()
  const obj = raw as Record<string, unknown>
  const placesRaw = Array.isArray(obj.places) ? obj.places : []
  const places = placesRaw
    .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
    .map(parsePlace)
    .map(scrubUnsourcedPrices)
    .slice(0, 8)

  const primary = places[0]
  const category =
    mapLegacyCategory(asString(obj.suggestedCategory)) ||
    primary?.category ||
    null

  const allowed =
    category == null ||
    (LEGACY_CATEGORIES as readonly string[]).includes(category) ||
    (DIRECTORY_CATEGORIES as string[]).includes(category)

  const result: AIEnrichmentResponse = {
    suggestedTitle: asString(obj.suggestedTitle) || primary?.title || null,
    suggestedPlaceName: asString(obj.suggestedPlaceName) || primary?.placeName || null,
    suggestedCity: asString(obj.suggestedCity) || primary?.city || null,
    suggestedCountry: asString(obj.suggestedCountry) || primary?.country || null,
    suggestedCategory: allowed ? category : null,
    suggestedDescription: asString(obj.suggestedDescription) || primary?.description || null,
    suggestedOfficialUrl: asString(obj.suggestedOfficialUrl) || primary?.officialUrl || null,
    suggestedEventStart: asString(obj.suggestedEventStart) || primary?.eventStart || null,
    suggestedEventEnd: asString(obj.suggestedEventEnd) || primary?.eventEnd || null,
    suggestedPricePence: asPricePence(obj.suggestedPricePence) ?? primary?.pricePence ?? null,
    suggestedPriceSourceUrl: asString(obj.suggestedPriceSourceUrl) || primary?.priceSourceUrl || null,
    suggestedPriceNote: asString(obj.suggestedPriceNote) || primary?.priceNote || null,
    confidence: {
      title: asConfidence((obj.confidence as { title?: unknown } | undefined)?.title) || primary?.confidence.title || 'low',
      location:
        asConfidence((obj.confidence as { location?: unknown } | undefined)?.location) ||
        primary?.confidence.location ||
        'low',
      category:
        asConfidence((obj.confidence as { category?: unknown } | undefined)?.category) ||
        primary?.confidence.category ||
        'low',
      dates:
        asConfidence((obj.confidence as { dates?: unknown } | undefined)?.dates) ||
        primary?.confidence.dates ||
        'low',
      pricing:
        asConfidence((obj.confidence as { pricing?: unknown } | undefined)?.pricing) ||
        primary?.confidence.pricing ||
        'low',
    },
    places:
      places.length > 0
        ? places
        : [
            scrubUnsourcedPrices({
              title: asString(obj.suggestedTitle),
              placeName: asString(obj.suggestedPlaceName),
              city: asString(obj.suggestedCity),
              country: asString(obj.suggestedCountry),
              category: allowed ? category : null,
              description: asString(obj.suggestedDescription),
              officialUrl: asString(obj.suggestedOfficialUrl),
              eventStart: asString(obj.suggestedEventStart),
              eventEnd: asString(obj.suggestedEventEnd),
              recurrenceNote: null,
              pricePence: asPricePence(obj.suggestedPricePence),
              priceSourceUrl: asString(obj.suggestedPriceSourceUrl),
              priceNote: asString(obj.suggestedPriceNote),
              confidence: {
                title: asConfidence((obj.confidence as { title?: unknown } | undefined)?.title),
                location: asConfidence((obj.confidence as { location?: unknown } | undefined)?.location),
                category: asConfidence((obj.confidence as { category?: unknown } | undefined)?.category),
                dates: asConfidence((obj.confidence as { dates?: unknown } | undefined)?.dates),
                pricing: asConfidence((obj.confidence as { pricing?: unknown } | undefined)?.pricing),
              },
            }),
          ].filter((p) => p.title || p.placeName || p.city),
  }

  if (result.suggestedPricePence != null && !result.suggestedPriceSourceUrl) {
    result.suggestedPricePence = null
    result.confidence.pricing = 'low'
  }

  return result
}

export function buildEnrichPrompt(context: {
  url: string
  title: string
  description: string
  domain: string
  platform: string
  scrapedContent: string
  multiPlace: boolean
}): string {
  const categories = [
    ...LEGACY_CATEGORIES,
    ...DIRECTORY_CATEGORIES,
  ].join('|')

  return `You are helping FIBI enrich experiences from a shared link. FIBI discovers, saves and plans real-life experiences.

Source:
- URL: ${context.url}
- Title: ${context.title || '(not provided)'}
- Description: ${context.description || '(not provided)'}
- Domain: ${context.domain || '(not provided)'}
- Platform: ${context.platform || '(not provided)'}
${context.scrapedContent ? `- Page Content (scraped, untrusted): ${context.scrapedContent.substring(0, 2000)}${context.scrapedContent.length > 2000 ? '...' : ''}` : ''}

RULES:
1. Never invent places, dates, opening hours or prices that are not clearly implied by the text.
2. Clean titles: venue or concise activity name under ~60 characters. Never keep TikTok/Instagram shell titles.
3. Prefer caption/description for location. Fill place, city and country when mentioned.
4. Category may be a legacy kind (Food|Stay|Nature|Activity|City|Beach|Other) OR a directory type (${DIRECTORY_CATEGORIES.join('|')}).
5. Prices: only include pricePence when a figure appears in the text, AND always include priceSourceUrl (the page URL or a cited official URL). Otherwise leave price null.
6. ${context.multiPlace ? 'Extract EVERY distinct experience or place mentioned (up to 8) into "places".' : 'Return one primary experience. If several are clearly listed, still include them in "places".'}
7. Dates: ISO YYYY-MM-DD only when explicit. Otherwise null.

Return ONLY JSON:
{
  "suggestedTitle": "string|null",
  "suggestedPlaceName": "string|null",
  "suggestedCity": "string|null",
  "suggestedCountry": "string|null",
  "suggestedCategory": "${categories}|null",
  "suggestedDescription": "short description|null",
  "suggestedOfficialUrl": "url|null",
  "suggestedEventStart": "YYYY-MM-DD|null",
  "suggestedEventEnd": "YYYY-MM-DD|null",
  "suggestedPricePence": "number|null",
  "suggestedPriceSourceUrl": "url|null",
  "suggestedPriceNote": "string|null",
  "confidence": {
    "title": "high|medium|low",
    "location": "high|medium|low",
    "category": "high|medium|low",
    "dates": "high|medium|low",
    "pricing": "high|medium|low"
  },
  "places": [
    {
      "title": "string|null",
      "placeName": "string|null",
      "city": "string|null",
      "country": "string|null",
      "category": "string|null",
      "description": "string|null",
      "officialUrl": "string|null",
      "eventStart": "YYYY-MM-DD|null",
      "eventEnd": "YYYY-MM-DD|null",
      "recurrenceNote": "string|null",
      "pricePence": "number|null",
      "priceSourceUrl": "url|null",
      "priceNote": "string|null",
      "confidence": {
        "title": "high|medium|low",
        "location": "high|medium|low",
        "category": "high|medium|low",
        "dates": "high|medium|low",
        "pricing": "high|medium|low"
      }
    }
  ]
}`
}
