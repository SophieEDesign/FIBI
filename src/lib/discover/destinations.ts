/**
 * SEO destination hubs for published catalogue experiences.
 * Thin pages (fewer than MIN_HUB_ITEMS published experiences) are not indexable.
 */

import {
  createPublicDirectoryClient,
  isMissingDirectoryTableError,
  listApprovedDirectoryBoards,
} from '@/lib/experiences/repository'
import { mapExperienceRowToCatalogueItem } from '@/lib/experiences/mappers'
import { destinationSlug } from '@/lib/travel-guides-shared'
import { getDestinationHub, listGuideDestinations } from '@/lib/travel-guides'
import type { CatalogueItem } from '@/lib/discover/types'
import type { ApprovedDirectoryBoard, Experience } from '@/types/database'
import type { GuideCard } from '@/lib/travel-guides-shared'

/** Prefer quality over empty SEO shells. */
export const MIN_HUB_ITEMS = 3

export type DestinationLevel = 'country' | 'region' | 'city'

export interface ExperienceDestinationHub {
  slug: string
  label: string
  level: DestinationLevel
  experiences: CatalogueItem[]
  stays: CatalogueItem[]
  restaurants: CatalogueItem[]
  events: CatalogueItem[]
  guides: GuideCard[]
  collections: ApprovedDirectoryBoard[]
  totalPublished: number
}

function matchesHub(exp: Experience, slug: string): DestinationLevel | null {
  if (exp.city && destinationSlug(exp.city) === slug) return 'city'
  if (exp.region && destinationSlug(exp.region) === slug) return 'region'
  if (exp.country && destinationSlug(exp.country) === slug) return 'country'
  return null
}

function preferredLabel(exps: Experience[], slug: string, level: DestinationLevel): string {
  for (const exp of exps) {
    const raw =
      level === 'city' ? exp.city : level === 'region' ? exp.region : exp.country
    if (raw && destinationSlug(raw) === slug) return raw.trim()
  }
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

/**
 * List destination slugs that have enough published experiences to index.
 */
export async function listExperienceDestinationHubs(): Promise<
  Array<{ slug: string; label: string; level: DestinationLevel; count: number }>
> {
  const supabase = createPublicDirectoryClient()
  if (!supabase) return []

  const { data, error } = await supabase
    .from('experiences')
    .select('city, region, country')
    .eq('status', 'published')

  if (isMissingDirectoryTableError(error) || error || !data) return []

  const counts = new Map<string, { label: string; level: DestinationLevel; count: number }>()
  const rank = { city: 3, region: 2, country: 1 }

  const bump = (raw: string | null, level: DestinationLevel) => {
    if (!raw?.trim()) return
    const slug = destinationSlug(raw)
    if (!slug) return
    const prev = counts.get(slug)
    if (prev) {
      if (rank[level] >= rank[prev.level]) {
        counts.set(slug, { label: raw.trim(), level, count: prev.count + 1 })
      } else {
        counts.set(slug, { ...prev, count: prev.count + 1 })
      }
    } else {
      counts.set(slug, { label: raw.trim(), level, count: 1 })
    }
  }

  for (const row of data) {
    bump(row.city, 'city')
    bump(row.region, 'region')
    bump(row.country, 'country')
  }

  const guideDests = await listGuideDestinations().catch(() => [])
  for (const g of guideDests) {
    if (g.count < 2) continue
    if (!counts.has(g.slug)) {
      counts.set(g.slug, { label: g.label, level: 'country', count: 0 })
    }
  }

  return [...counts.entries()]
    .map(([slug, v]) => ({ slug, ...v }))
    .filter((h) => {
      if (h.count >= MIN_HUB_ITEMS) return true
      const guides = guideDests.find((g) => g.slug === h.slug)
      return Boolean(guides && guides.count >= 2 && h.count >= 1)
    })
    .sort((a, b) => a.label.localeCompare(b.label))
}

export async function getExperienceDestinationHub(
  slugParam: string
): Promise<ExperienceDestinationHub | null> {
  const slug = destinationSlug(slugParam)
  if (!slug) return null

  const supabase = createPublicDirectoryClient()
  if (!supabase) return null

  const { data: rows, error } = await supabase
    .from('experiences')
    .select('*')
    .eq('status', 'published')
    .order('featured', { ascending: false })
    .order('published_at', { ascending: false })

  if (isMissingDirectoryTableError(error) || error || !rows) return null

  const matched: { exp: Experience; level: DestinationLevel }[] = []
  for (const row of rows as Experience[]) {
    const level = matchesHub(row, slug)
    if (level) matched.push({ exp: row, level })
  }

  const guideHub = await getDestinationHub(slug).catch(() => null)
  const guideCount = guideHub?.guides.length ?? 0
  const totalPublished = matched.length

  const thinOk = totalPublished >= MIN_HUB_ITEMS || (guideCount >= 2 && totalPublished >= 1)
  if (!thinOk) return null

  const levelRank = { city: 3, region: 2, country: 1 }
  const level = matched.reduce<DestinationLevel>(
    (best, m) => (levelRank[m.level] > levelRank[best] ? m.level : best),
    matched[0]?.level ?? 'country'
  )

  const items = matched.map(({ exp }) => mapExperienceRowToCatalogueItem(exp))
  const stays = items.filter((i) => i.category === 'places_to_stay' || i.nights > 0)
  const restaurants = items.filter((i) => i.category === 'restaurant')
  const events = items.filter((i) =>
    ['event', 'festival', 'concert', 'sport'].includes(i.category)
  )
  const used = new Set([...stays, ...restaurants, ...events].map((i) => i.id))
  const experiences = items.filter((i) => !used.has(i.id))

  const label = preferredLabel(
    matched.map((m) => m.exp),
    slug,
    level
  )

  const boards = await listApprovedDirectoryBoards().catch(() => [])
  const collections = boards.filter((b) => {
    const city = (b.primary_city || '').toLowerCase()
    return (
      city.includes(label.toLowerCase()) ||
      destinationSlug(b.primary_city || '') === slug ||
      label.toLowerCase().includes(city)
    )
  })

  return {
    slug,
    label,
    level,
    experiences,
    stays,
    restaurants,
    events,
    guides: guideHub?.guides ?? [],
    collections,
    totalPublished,
  }
}
