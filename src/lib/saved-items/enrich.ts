/**
 * Server-side enrichment for a private saved_item.
 * Fills empty title/location/category; price suggestions are returned for confirm only.
 */

import { mapLegacyCategory } from '@/lib/ai-enrich/types'
import { deriveLocationStatus } from '@/lib/location-status'
import {
  cleanOGTitle,
  detectPlatform,
  generateHostnameTitle,
  getHostname,
  isGenericOgTitle,
} from '@/lib/utils'
import type { SupabaseClient } from '@supabase/supabase-js'

export type SavedItemEnrichMode = 'full' | 'price'

export type PriceSuggestion = {
  adultTicketPence: number
  sourceUrl: string
  note: string | null
}

export type EnrichSuggestions = {
  title: string | null
  placeName: string | null
  city: string | null
  country: string | null
  category: string | null
  description: string | null
  officialUrl: string | null
  price: PriceSuggestion | null
}

export type EnrichResult = {
  ok: boolean
  applied: string[]
  suggestions: EnrichSuggestions
  message?: string
}

type MetaPayload = {
  title?: string | null
  description?: string | null
  image?: string | null
  scrapedContent?: string | null
}

type AiPayload = {
  suggestedTitle?: string | null
  suggestedPlaceName?: string | null
  suggestedCity?: string | null
  suggestedCountry?: string | null
  suggestedCategory?: string | null
  suggestedDescription?: string | null
  suggestedOfficialUrl?: string | null
  suggestedPricePence?: number | null
  suggestedPriceSourceUrl?: string | null
  suggestedPriceNote?: string | null
  confidence?: {
    title?: string
    location?: string
    category?: string
    pricing?: string
  }
  places?: Array<{
    title?: string | null
    placeName?: string | null
    city?: string | null
    country?: string | null
    category?: string | null
    description?: string | null
    officialUrl?: string | null
    pricePence?: number | null
    priceSourceUrl?: string | null
    priceNote?: string | null
  }>
  error?: string
}

type Geocoded = {
  place_name: string
  place_id: string
  latitude: number
  longitude: number
  formatted_address: string
  city: string | null
  country: string | null
}

function emptySuggestions(): EnrichSuggestions {
  return {
    title: null,
    placeName: null,
    city: null,
    country: null,
    category: null,
    description: null,
    officialUrl: null,
    price: null,
  }
}

function isThinTitle(title: string | null | undefined): boolean {
  const t = (title || '').trim()
  if (!t) return true
  if (isGenericOgTitle(t)) return true
  if (/^place from\s+/i.test(t) || /^experience from\s+/i.test(t)) return true
  return false
}

function buildLocationQuery(parts: {
  placeName?: string | null
  city?: string | null
  country?: string | null
}): string | null {
  const query = [parts.placeName, parts.city, parts.country]
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean)
    .join(', ')
  return query || null
}

async function fetchJson(
  origin: string,
  path: string,
  body: unknown,
  cookie: string
): Promise<unknown | null> {
  try {
    const res = await fetch(`${origin}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

async function geocodePlace(query: string, cookie: string, origin: string): Promise<Geocoded | null> {
  const data = (await fetchJson(origin, '/api/places', { query }, cookie)) as {
    place?: {
      place_id?: string
      name?: string
      formatted_address?: string
      geometry?: { location?: { lat?: number; lng?: number } }
    } | null
    city?: string | null
    country?: string | null
  } | null
  if (!data?.place?.geometry?.location) return null
  const lat = data.place.geometry.location.lat
  const lng = data.place.geometry.location.lng
  if (typeof lat !== 'number' || typeof lng !== 'number') return null
  return {
    place_name: data.place.name || query,
    place_id: data.place.place_id || '',
    latitude: lat,
    longitude: lng,
    formatted_address: data.place.formatted_address || '',
    city: data.city || null,
    country: data.country || null,
  }
}

function pickPrice(ai: AiPayload): PriceSuggestion | null {
  const primary = Array.isArray(ai.places) && ai.places.length > 0 ? ai.places[0] : null
  const pence =
    typeof ai.suggestedPricePence === 'number'
      ? ai.suggestedPricePence
      : typeof primary?.pricePence === 'number'
        ? primary.pricePence
        : null
  const sourceUrl =
    (typeof ai.suggestedPriceSourceUrl === 'string' && ai.suggestedPriceSourceUrl.trim()) ||
    (typeof primary?.priceSourceUrl === 'string' && primary.priceSourceUrl.trim()) ||
    null
  if (pence == null || !sourceUrl) return null
  return {
    adultTicketPence: Math.round(pence),
    sourceUrl,
    note:
      (typeof ai.suggestedPriceNote === 'string' && ai.suggestedPriceNote.trim()) ||
      (typeof primary?.priceNote === 'string' && primary.priceNote.trim()) ||
      null,
  }
}

export async function enrichSavedItem(options: {
  supabase: SupabaseClient
  itemId: string
  userId: string
  origin: string
  cookie: string
  mode?: SavedItemEnrichMode
}): Promise<EnrichResult> {
  const mode: SavedItemEnrichMode = options.mode === 'price' ? 'price' : 'full'
  const { supabase, itemId, userId, origin, cookie } = options

  const { data: item, error } = await supabase
    .from('saved_items')
    .select('*')
    .eq('id', itemId)
    .eq('user_id', userId)
    .maybeSingle()

  if (error || !item) {
    return { ok: false, applied: [], suggestions: emptySuggestions(), message: 'Place not found.' }
  }

  const url = typeof item.url === 'string' ? item.url.trim() : ''
  if (!url) {
    return { ok: false, applied: [], suggestions: emptySuggestions(), message: 'No link to enrich from.' }
  }

  const needsMeta =
    !item.thumbnail_url ||
    isThinTitle(item.title) ||
    !(item.description || '').trim()

  let meta: MetaPayload = {}
  if (needsMeta || mode === 'price') {
    meta = ((await fetchJson(origin, '/api/metadata', { url }, cookie)) as MetaPayload) || {}
  }

  const caption =
    (item.description || '').trim() ||
    (meta.description || '').trim() ||
    (meta.scrapedContent || '').trim() ||
    null

  const currentTitle = (item.title || '').trim()
  const enrichTitle =
    (!isThinTitle(currentTitle) ? currentTitle : null) ||
    cleanOGTitle(meta.title) ||
    meta.title ||
    null

  let ai =
    ((await fetchJson(
      origin,
      '/api/ai-enrich',
      {
        url,
        title: enrichTitle,
        description: caption,
        domain: getHostname(url) || null,
        platform: detectPlatform(url) || item.platform || null,
        scrapedContent: meta.scrapedContent || caption || null,
        multiPlace: true,
      },
      cookie
    )) as AiPayload | null) || {}

  const primary =
    Array.isArray(ai.places) && ai.places.length > 0
      ? {
          suggestedTitle: ai.places[0].title ?? ai.suggestedTitle,
          suggestedPlaceName: ai.places[0].placeName ?? ai.suggestedPlaceName,
          suggestedCity: ai.places[0].city ?? ai.suggestedCity,
          suggestedCountry: ai.places[0].country ?? ai.suggestedCountry,
          suggestedCategory: ai.places[0].category ?? ai.suggestedCategory,
          suggestedDescription: ai.places[0].description ?? ai.suggestedDescription,
          suggestedOfficialUrl: ai.places[0].officialUrl ?? ai.suggestedOfficialUrl,
        }
      : ai

  const suggestions: EnrichSuggestions = {
    title: primary.suggestedTitle || null,
    placeName: primary.suggestedPlaceName || null,
    city: primary.suggestedCity || null,
    country: primary.suggestedCountry || null,
    category: mapLegacyCategory(primary.suggestedCategory ?? null),
    description: primary.suggestedDescription || caption || null,
    officialUrl: primary.suggestedOfficialUrl || item.official_url || null,
    price: null,
  }

  // Price mode: try official page when we have one
  if (mode === 'price') {
    const official =
      (typeof suggestions.officialUrl === 'string' && suggestions.officialUrl.trim()) ||
      (typeof item.official_url === 'string' && item.official_url.trim()) ||
      null

    if (official && official !== url) {
      const officialMeta =
        ((await fetchJson(origin, '/api/metadata', { url: official }, cookie)) as MetaPayload) || {}
      const priceAi =
        ((await fetchJson(
          origin,
          '/api/ai-enrich',
          {
            url: official,
            title: suggestions.placeName || suggestions.title || enrichTitle,
            description: officialMeta.description || suggestions.description,
            domain: getHostname(official) || null,
            platform: null,
            scrapedContent: officialMeta.scrapedContent || officialMeta.description || null,
            multiPlace: false,
          },
          cookie
        )) as AiPayload | null) || {}
      suggestions.price = pickPrice(priceAi)
      if (!suggestions.officialUrl && official) suggestions.officialUrl = official
    } else {
      suggestions.price = pickPrice(ai)
    }
  }

  const applied: string[] = []
  const patch: Record<string, unknown> = {}

  if (mode === 'full') {
    if (isThinTitle(item.title)) {
      const nextTitle =
        (suggestions.title && !isGenericOgTitle(suggestions.title) ? suggestions.title : null) ||
        cleanOGTitle(meta.title) ||
        (meta.title && !isGenericOgTitle(meta.title) ? meta.title : null) ||
        generateHostnameTitle(url)
      if (nextTitle) {
        patch.title = nextTitle
        applied.push('title')
      }
    }

    if (!(item.description || '').trim() && suggestions.description) {
      patch.description = suggestions.description
      applied.push('description')
    }

    if (!item.thumbnail_url && meta.image) {
      patch.thumbnail_url = meta.image
      applied.push('thumbnail_url')
    }

    const hasCoords = item.latitude != null && item.longitude != null
    if (!hasCoords) {
      const searchQuery = buildLocationQuery({
        placeName: suggestions.placeName || item.place_name,
        city: suggestions.city || item.location_city,
        country: suggestions.country || item.location_country,
      })
      const place = searchQuery ? await geocodePlace(searchQuery, cookie, origin) : null
      if (place) {
        patch.place_name = place.place_name
        patch.place_id = place.place_id || null
        patch.latitude = place.latitude
        patch.longitude = place.longitude
        patch.formatted_address = place.formatted_address || null
        patch.location_city = place.city || suggestions.city || item.location_city
        patch.location_country = place.country || suggestions.country || item.location_country
        patch.location_status = deriveLocationStatus({
          latitude: place.latitude,
          longitude: place.longitude,
          place_id: place.place_id,
          place_name: place.place_name,
          location_city: place.city,
          location_country: place.country,
          formatted_address: place.formatted_address,
        })
        applied.push('location')
      } else {
        if (!item.place_name && suggestions.placeName) {
          patch.place_name = suggestions.placeName
          applied.push('place_name')
        }
        if (!item.location_city && suggestions.city) {
          patch.location_city = suggestions.city
          applied.push('location_city')
        }
        if (!item.location_country && suggestions.country) {
          patch.location_country = suggestions.country
          applied.push('location_country')
        }
        if (Object.keys(patch).some((k) => ['place_name', 'location_city', 'location_country'].includes(k))) {
          patch.location_status = deriveLocationStatus({
            ...item,
            ...patch,
          })
        }
      }
    }

    if (!item.category && suggestions.category) {
      const conf = ai.confidence?.category
      // Apply when confident, or when the model did not send confidence
      if (conf === 'high' || conf === 'medium' || !conf) {
        patch.category = JSON.stringify([suggestions.category])
        applied.push('category')
      }
    }

    if (!item.official_url && suggestions.officialUrl) {
      patch.official_url = suggestions.officialUrl
      applied.push('official_url')
    }
  }

  // Never auto-write prices into cost scenarios — suggestions only.

  if (Object.keys(patch).length > 0) {
    const { error: updateError } = await supabase
      .from('saved_items')
      .update(patch)
      .eq('id', itemId)
      .eq('user_id', userId)
    if (updateError) {
      return {
        ok: false,
        applied: [],
        suggestions,
        message: "That didn't work. Try again.",
      }
    }
  }

  // Directory match (best effort, never blocks)
  if (
    mode === 'full' &&
    !item.experience_id &&
    (patch.place_id || patch.latitude != null || item.place_id || item.latitude != null || url)
  ) {
    try {
      const matchBody = {
        name: (patch.place_name as string) || item.place_name || (patch.title as string) || item.title,
        venueName: (patch.place_name as string) || item.place_name,
        city: (patch.location_city as string) || item.location_city,
        country: (patch.location_country as string) || item.location_country,
        latitude: (patch.latitude as number) ?? item.latitude,
        longitude: (patch.longitude as number) ?? item.longitude,
        googlePlaceId: (patch.place_id as string) || item.place_id,
        url,
      }
      const matchJson = (await fetchJson(origin, '/api/experiences/match', matchBody, cookie)) as {
        decision?: string
        topMatch?: { experienceId?: string; occurrenceId?: string | null }
      } | null
      if (matchJson?.decision === 'auto_link' && matchJson.topMatch?.experienceId) {
        await supabase
          .from('saved_items')
          .update({
            experience_id: matchJson.topMatch.experienceId,
            experience_occurrence_id: matchJson.topMatch.occurrenceId ?? null,
            experience_match_status: 'linked',
          })
          .eq('id', itemId)
          .eq('user_id', userId)
        applied.push('experience_link')
      } else if (matchJson?.decision === 'manual_review' && matchJson.topMatch) {
        await supabase
          .from('saved_items')
          .update({ experience_match_status: 'candidate_suggested' })
          .eq('id', itemId)
          .eq('user_id', userId)
        applied.push('experience_candidate')
      }
    } catch {
      // ignore
    }
  }

  // Rehost thumbnail if we just set a CDN URL
  if (applied.includes('thumbnail_url') && typeof patch.thumbnail_url === 'string') {
    void fetchJson(
      origin,
      '/api/persist-thumbnail',
      { itemId, imageUrl: patch.thumbnail_url },
      cookie
    )
  }

  let message: string | undefined
  if (mode === 'price') {
    message = suggestions.price
      ? 'Found a price. Confirm to use it.'
      : "Couldn't find a price. You can add it yourself."
  }

  return { ok: true, applied, suggestions, message }
}
