/** Cross-links for an experience detail page. */

import { boardPlace } from '@/lib/discover/board-regions'
import { BROAD_PLACES, containsWords, experiencePlaces, normaliseText, placeSlug } from '@/lib/discover/places'
import type { CatalogueItem } from '@/lib/discover/types'
import type { GuideCard } from '@/lib/travel-guides-shared'
import type { ApprovedDirectoryBoard } from '@/types/database'

function specificPlaces(item: CatalogueItem): string[] {
  return experiencePlaces(item)
    .map(normaliseText)
    .filter((p) => p && !BROAD_PLACES.has(p))
}

function overlaps(places: string[], value: string | null | undefined): boolean {
  const other = normaliseText(value)
  if (!other || BROAD_PLACES.has(other)) return false
  return places.some((p) => p === other || containsWords(other, p) || containsWords(p, other))
}

/** Up to three other experiences: same place first, then the same category. */
export function relatedExperiences(item: CatalogueItem, catalogue: CatalogueItem[], limit = 3): CatalogueItem[] {
  const places = specificPlaces(item)
  const others = catalogue.filter((c) => c.id !== item.id && !(item.experienceId && c.experienceId === item.experienceId))
  const samePlace = (c: CatalogueItem) => specificPlaces(c).some((p) => places.includes(p))
  const rank = (c: CatalogueItem) => (samePlace(c) ? 2 : 0) + (c.category === item.category ? 1 : 0)
  return others
    .map((c, index) => ({ c, index, r: rank(c) }))
    .filter((x) => x.r > 0)
    .sort((a, b) => b.r - a.r || Number(Boolean(b.c.featured)) - Number(Boolean(a.c.featured)) || a.index - b.index)
    .slice(0, limit)
    .map((x) => x.c)
}

export function relatedBoards(item: CatalogueItem, boards: ApprovedDirectoryBoard[], limit = 3): ApprovedDirectoryBoard[] {
  const places = specificPlaces(item)
  if (places.length === 0) return []
  return boards.filter((b) => overlaps(places, boardPlace(b))).slice(0, limit)
}

export function relatedGuides(item: CatalogueItem, guides: GuideCard[], limit = 3): GuideCard[] {
  const places = specificPlaces(item)
  if (places.length === 0) return []
  return guides
    .filter((g) => {
      if (overlaps(places, g.destination_name) || overlaps(places, g.city) || overlaps(places, g.country)) return true
      const title = normaliseText(g.title)
      return places.some((p) => containsWords(title, p))
    })
    .slice(0, limit)
}

/** The most specific existing place hub for this experience. */
export function relatedHub<H extends { slug: string; level: 'country' | 'region' | 'city' }>(
  item: CatalogueItem,
  hubs: H[]
): H | null {
  const slugs = [item.city, item.region, ...experiencePlaces(item), item.country].map(placeSlug).filter(Boolean)
  for (const slug of slugs) {
    const hub = hubs.find((h) => h.slug === slug)
    if (hub) return hub
  }
  return null
}
