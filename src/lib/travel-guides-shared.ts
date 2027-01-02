/**
 * Client-safe Travel Guide helpers (no next/headers / server Supabase).
 */

import { slugify } from '@/lib/slugify'
import { deriveLocationStatus } from '@/lib/location-status'
import type { TravelGuide, TravelGuidePlace } from '@/types/database'

export function getSiteUrl(): string {
  if (typeof process !== 'undefined') {
    if (process.env.NEXT_PUBLIC_SITE_URL) {
      return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '')
    }
    if (process.env.VERCEL_URL) {
      return `https://${process.env.VERCEL_URL}`.replace(/\/+$/, '')
    }
  }
  return 'https://fibi.world'
}

export function destinationSlug(input: string): string {
  return slugify(input).slice(0, 60) || 'destination'
}

/** Ready-made boards that sit beside a published guide. */
export const GUIDE_BOARD_BY_SLUG: Record<string, { slug: string; name: string }> = {
  'north-wales-hidden-gems': { slug: 'north-wales-escapes', name: 'North Wales escapes' },
}

export function boardForGuide(slug: string | null | undefined): { slug: string; name: string } | null {
  if (!slug) return null
  return GUIDE_BOARD_BY_SLUG[slug] ?? null
}

/** Prefer country for destination hubs; fall back to destination_name. */
export function guideDestinationKey(
  guide: Pick<TravelGuide, 'country' | 'destination_name'>
): string | null {
  const raw = (guide.country || guide.destination_name || '').trim()
  return raw || null
}

export function sourceCtaLabel(platform: string | null | undefined): string {
  const p = (platform || '').toLowerCase()
  if (p.includes('tiktok')) return 'Watch the TikTok'
  if (p.includes('instagram')) return 'View original post'
  if (p.includes('youtube')) return 'See video'
  if (p.includes('google')) return 'View on Maps'
  return 'View original'
}

export function videoCtaLabel(platform: string | null | undefined): string {
  const p = (platform || '').toLowerCase()
  if (p.includes('tiktok')) return 'Watch the TikTok'
  if (p.includes('instagram')) return 'Watch the Reel'
  if (p.includes('youtube')) return 'See video'
  return 'Watch the video'
}

export function foundOnLabel(platform: string | null | undefined): string {
  const p = (platform || '').toLowerCase()
  if (p.includes('tiktok')) return 'Found on TikTok'
  if (p.includes('instagram')) return 'Found on Instagram'
  if (p.includes('youtube')) return 'Found on YouTube'
  return 'Found on the web'
}

export type GuideCard = Pick<
  TravelGuide,
  | 'id'
  | 'title'
  | 'slug'
  | 'excerpt'
  | 'destination_name'
  | 'city'
  | 'country'
  | 'cover_image_url'
  | 'featured'
  | 'published_at'
  | 'updated_at'
> & { place_count?: number }

/** Page title without the brand suffix, which the root layout template adds. */
export function guideMetaTitle(guide: Pick<TravelGuide, 'title' | 'seo_title'>): string {
  const strip = (value: string | null | undefined) =>
    (value || '').replace(/(?:\s*[|–—·-]\s*FIBI\s*)+$/i, '').trim()
  return strip(guide.seo_title) || strip(guide.title) || 'Travel guide'
}

/** First featured guide, or the newest one when nothing is featured. */
export function leadGuide<T extends Pick<GuideCard, 'featured'>>(guides: T[]): T | null {
  return guides.find((g) => g.featured) ?? guides[0] ?? null
}

export type GuideDestinationChip = { slug: string; label: string; href: string; count: number }

/** One chip per destination: a single guide opens directly, two or more open the hub. */
export function guideDestinationChips(
  guides: Pick<GuideCard, 'slug' | 'country' | 'destination_name' | 'city'>[],
  basePath = '/travel-guides'
): GuideDestinationChip[] {
  const groups = new Map<string, { label: string; guides: typeof guides }>()
  for (const guide of guides) {
    const label = guideDestinationKey(guide)
    if (!label) continue
    const slug = destinationSlug(label)
    const group = groups.get(slug)
    if (group) group.guides.push(guide)
    else groups.set(slug, { label, guides: [guide] })
  }

  return [...groups.entries()]
    .map(([slug, { label, guides: members }]) => {
      if (members.length >= 2) {
        return { slug, label, href: `/travel-guides/in/${slug}`, count: members.length }
      }
      const only = members[0]
      return {
        slug,
        label: only.destination_name?.trim() || only.city?.trim() || label,
        href: `${basePath}/${only.slug}`,
        count: 1,
      }
    })
    .sort((a, b) => a.label.localeCompare(b.label))
}

/** TikTok, Instagram or YouTube when the platform is one of them. */
export function socialGuidePlatform(platform: string | null | undefined): string | null {
  const match = (platform || '').match(/tiktok|instagram|youtube/i)
  if (!match) return null
  return { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' }[match[0].toLowerCase()]!
}

export function saveAllLabel(count: number): string {
  return count === 1 ? 'Save this place' : `Save all ${count} places`
}

export function parseGuidePlaceDescription(raw: string | null | undefined): {
  body: string
  category: string | null
  goodFor: string[]
  tip: { label: string; text: string } | null
} {
  const text = raw || ''
  const category = text.match(/FIBI category:[ \t]*(.+)$/im)?.[1]?.trim() || null
  const goodFor =
    text
      .match(/Good for:[ \t]*(.+)$/im)?.[1]
      ?.split(/[·|,]/)
      .map((t) => t.trim())
      .filter(Boolean) || []
  const tipMatch = text.match(/^FIBI (tip|save):[ \t]*(.+)$/im)
  const tip = tipMatch
    ? { label: `FIBI ${tipMatch[1].toLowerCase()}`, text: tipMatch[2].trim() }
    : null
  let body = text.replace(/Good for:.*$/im, '').replace(/FIBI category:.*$/im, '')
  if (tipMatch) body = body.replace(tipMatch[0], '')
  return { body: body.replace(/\n{3,}/g, '\n\n').trim(), category, goodFor, tip }
}

/** Links shown on a place card: a video, and a separate reference page. */
export function guidePlaceLinks(
  place: Pick<TravelGuidePlace, 'source_url' | 'source_platform' | 'video_url'>
): { videoUrl: string | null; referenceUrl: string | null; referenceIsSocial: boolean } {
  const source = place.source_url?.trim() || null
  const uploaded = place.video_url?.trim() || null
  const referenceIsSocial = Boolean(
    source && /tiktok|instagram|youtube|youtu\.be/i.test(`${place.source_platform || ''} ${source}`)
  )
  const videoUrl = uploaded || (referenceIsSocial ? source : null)
  return {
    videoUrl,
    referenceUrl: source && source !== videoUrl ? source : null,
    referenceIsSocial: Boolean(source && /tiktok|instagram|youtube|youtu\.be/i.test(source)),
  }
}

/** Non-social reference links used by two or more places in one guide. */
export function sharedGuideSources(
  places: Pick<TravelGuidePlace, 'source_url' | 'source_platform' | 'video_url'>[]
): { url: string; label: string }[] {
  const counts = new Map<string, number>()
  for (const place of places) {
    const { referenceUrl, referenceIsSocial } = guidePlaceLinks(place)
    if (!referenceUrl || referenceIsSocial) continue
    counts.set(referenceUrl, (counts.get(referenceUrl) || 0) + 1)
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([url]) => {
      try {
        return { url, label: new URL(url).hostname.replace(/^www\./, '') }
      } catch {
        return { url, label: url }
      }
    })
}

export function groupPlacesBySection(
  places: TravelGuidePlace[]
): { section: string; places: TravelGuidePlace[] }[] {
  const order: string[] = []
  const map = new Map<string, TravelGuidePlace[]>()

  for (const place of places) {
    const section = (place.section || '').trim() || 'Places'
    if (!map.has(section)) {
      map.set(section, [])
      order.push(section)
    }
    map.get(section)!.push(place)
  }

  return order.map((section) => ({ section, places: map.get(section)! }))
}

/** Map a guide place into a saved_items insert row (without user_id / itinerary). */
export function guidePlaceToSavedItemFields(place: TravelGuidePlace) {
  const lat = place.latitude
  const lng = place.longitude
  const url =
    place.video_url?.trim() ||
    place.source_url?.trim() ||
    (place.place_id
      ? `https://www.google.com/maps/place/?q=place_id:${place.place_id}`
      : `https://fibi.world/travel-guides#${place.id}`)

  return {
    url,
    platform:
      place.source_platform?.trim() ||
      (place.video_url?.trim() ? 'TikTok' : 'Web'),
    title: place.name,
    description: place.description,
    thumbnail_url: place.image_url,
    screenshot_url: null as string | null,
    location_country: place.location_country,
    location_city: place.location_city,
    place_name: place.name,
    place_id: place.place_id,
    latitude: lat,
    longitude: lng,
    formatted_address: place.formatted_address,
    category: sectionToCategory(place.section),
    notes: null as string | null,
    liked: false,
    visited: false,
    planned: false,
    location_status: deriveLocationStatus({
      latitude: lat,
      longitude: lng,
      place_id: place.place_id,
      place_name: place.name,
      location_city: place.location_city,
      location_country: place.location_country,
      formatted_address: place.formatted_address,
    }),
  }
}

function sectionToCategory(section: string | null): string | null {
  if (!section) return null
  const s = section.toLowerCase()
  if (s.includes('beach')) return 'Beach'
  if (s.includes('restaurant') || s.includes('food') || s.includes('café') || s.includes('cafe'))
    return 'Food'
  if (s.includes('stay') || s.includes('hotel')) return 'Stay'
  if (s.includes('nature') || s.includes('hike') || s.includes('viewpoint')) return 'Nature'
  if (s.includes('city') || s.includes('village')) return 'City'
  if (s.includes('do') || s.includes('activity')) return 'Activity'
  return 'Other'
}

export function defaultBoardNameFromGuide(
  guide: Pick<TravelGuide, 'destination_name' | 'title'>
): string {
  if (guide.destination_name?.trim()) {
    return `${guide.destination_name.trim()} Ideas`
  }
  return guide.title
}

export function formatGuideDate(iso: string | null | undefined): string | null {
  if (!iso) return null
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
    })
  } catch {
    return null
  }
}
