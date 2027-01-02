/**
 * Quick filters for the Discover chip rows. Pure helpers shared by search and the page.
 */

import { containsWords, experiencePlaces, normaliseText, placeSlug } from '@/lib/discover/places'
import {
  DISCOVER_REGIONS,
  curatedRegionsForExperience,
  discoverRegionBySlug,
  experienceInDiscoverRegion,
} from '@/lib/discover/regions'
import { parseSeason, SEASON_LABELS } from '@/lib/discover/seasons'
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  isExperienceCategory,
  type CatalogueItem,
  type ExperienceCategory,
} from '@/lib/discover/types'

export const QUICK_FILTER_PARAMS = ['free', 'family', 'adults_only', 'place', 'season'] as const

/** Every Discover param carried between the list and detail pages. */
export const DISCOVER_PARAMS = [
  'from',
  'when',
  'adults',
  'children',
  'budget',
  'mpg',
  'fuel',
  'category',
  'stay',
  'miles',
  'hours',
  'q',
  ...QUICK_FILTER_PARAMS,
] as const

export type DiscoverParams = Record<string, string | string[] | undefined>

export function paramValue(sp: DiscoverParams, key: string): string {
  const value = sp[key]
  return (Array.isArray(value) ? value[0] : value) ?? ''
}

export function isFreeExperience(item: Pick<CatalogueItem, 'adultTicketPence' | 'priceStatus'>): boolean {
  return item.adultTicketPence === 0 || item.priceStatus === 'free'
}

export function isFamilyExperience(item: Pick<CatalogueItem, 'familyFriendly' | 'tags'>): boolean {
  return item.familyFriendly === true || (item.tags ?? []).some((t) => t.trim().toLowerCase() === 'family')
}

export function isAdultsOnlyExperience(item: Pick<CatalogueItem, 'adultsOnly'>): boolean {
  return item.adultsOnly === true
}

export function matchesPlace(
  item: Pick<CatalogueItem, 'where' | 'city' | 'region' | 'country'>,
  place: string
): boolean {
  const slug = placeSlug(place)
  if (!slug) return true
  if (discoverRegionBySlug(slug)) return experienceInDiscoverRegion(item, slug)
  const needle = normaliseText(slug.replace(/-/g, ' '))
  const labels = [...experiencePlaces(item), item.country].filter((label): label is string => Boolean(label?.trim()))
  return labels.some((label) => placeSlug(label) === slug || containsWords(normaliseText(label), needle))
}

export interface PlaceOption {
  slug: string
  label: string
  count: number
}

/** Curated Discover regions that have at least one published experience, in display order. */
export function listPlaceOptions(catalogue: CatalogueItem[]): PlaceOption[] {
  const counts = new Map<string, number>()
  for (const item of catalogue) {
    for (const slug of curatedRegionsForExperience(item)) {
      counts.set(slug, (counts.get(slug) ?? 0) + 1)
    }
  }
  return DISCOVER_REGIONS.filter((region) => (counts.get(region.slug) ?? 0) > 0).map((region) => ({
    slug: region.slug,
    label: region.label,
    count: counts.get(region.slug) ?? 0,
  }))
}

export function availableCategories(catalogue: CatalogueItem[]): ExperienceCategory[] {
  const present = new Set(catalogue.map((item) => item.category))
  return CATEGORY_ORDER.filter((c) => present.has(c))
}

export function currentMonthParam(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
}

/** Build a /discover link from the current params with some changed or removed. */
export function discoverHref(sp: DiscoverParams, changes: Record<string, string | null> = {}): string {
  const out = new URLSearchParams()
  for (const key of DISCOVER_PARAMS) {
    const value = key in changes ? changes[key] : paramValue(sp, key)
    if (value) out.set(key, value)
  }
  const text = out.toString()
  return `/discover${text ? `?${text}` : ''}`
}

export interface QuickChip {
  key: string
  label: string
  href: string
  active: boolean
}

export function quickFilterChips(
  catalogue: CatalogueItem[],
  sp: DiscoverParams,
  options: { now?: Date; availableInMonth?: (item: CatalogueItem, month: number) => boolean } = {}
): QuickChip[] {
  const now = options.now ?? new Date()
  const chips: QuickChip[] = []
  const flag = (key: 'free' | 'family' | 'adults_only', label: string, test: (item: CatalogueItem) => boolean) => {
    if (!catalogue.some(test)) return
    const active = paramValue(sp, key) === '1'
    chips.push({ key, label, active, href: discoverHref(sp, { [key]: active ? null : '1' }) })
  }

  flag('free', 'Free', isFreeExperience)

  const month = currentMonthParam(now)
  const monthNumber = now.getUTCMonth() + 1
  const inMonth = options.availableInMonth ?? (() => true)
  if (catalogue.some((item) => inMonth(item, monthNumber))) {
    const active = paramValue(sp, 'when') === month
    chips.push({ key: 'when', label: 'This month', active, href: discoverHref(sp, { when: active ? null : month }) })
  }

  flag('family', 'Family', isFamilyExperience)
  flag('adults_only', 'Adults only', isAdultsOnlyExperience)

  const category = paramValue(sp, 'category')
  for (const c of availableCategories(catalogue)) {
    const active = category === c
    chips.push({
      key: `category-${c}`,
      label: CATEGORY_LABELS[c],
      active,
      href: discoverHref(sp, { category: active ? null : c }),
    })
  }
  return chips
}

export function placeChips(places: PlaceOption[], sp: DiscoverParams): QuickChip[] {
  const current = placeSlug(paramValue(sp, 'place'))
  return places.map((p) => {
    const active = current === p.slug
    return { key: `place-${p.slug}`, label: p.label, active, href: discoverHref(sp, { place: active ? null : p.slug }) }
  })
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function monthLabel(value: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(value)
  const n = Number(m ? m[2] : value)
  if (!MONTHS[n - 1]) return value
  return m ? `${MONTHS[n - 1]} ${m[1]}` : MONTHS[n - 1]
}

/** Removable pills for the filters currently shaping results. */
export function activeFilters(sp: DiscoverParams, places: PlaceOption[] = []): Array<{ key: string; label: string; href: string }> {
  const out: Array<{ key: string; label: string; href: string }> = []
  const add = (key: string, label: string) => out.push({ key, label, href: discoverHref(sp, { [key]: null }) })
  const v = (key: string) => paramValue(sp, key)

  if (v('q')) add('q', `“${v('q')}”`)
  if (v('category')) {
    const labels = v('category').split(',').filter(isExperienceCategory).map((c) => CATEGORY_LABELS[c])
    if (labels.length) add('category', labels.join(', '))
  }
  const season = parseSeason(v('season'))
  if (season) add('season', SEASON_LABELS[season])
  if (v('place')) {
    const slug = placeSlug(v('place'))
    add('place', places.find((p) => p.slug === slug)?.label ?? discoverRegionBySlug(slug)?.label ?? v('place'))
  }
  if (v('free') === '1') add('free', 'Free')
  if (v('family') === '1') add('family', 'Family')
  if (v('adults_only') === '1') add('adults_only', 'Adults only')
  if (v('when') && v('when') !== 'any') add('when', monthLabel(v('when')))
  if (v('stay') === 'day') add('stay', 'Day trip')
  if (v('stay') === 'overnight') add('stay', 'Overnight stay')
  if (v('from')) add('from', `From ${v('from')}`)
  if (v('budget')) add('budget', `Budget £${v('budget').replace(/^£/, '')}`)
  if (v('miles')) add('miles', `Up to ${v('miles')} miles`)
  if (v('hours')) add('hours', `Up to ${v('hours')} ${v('hours') === '1' ? 'hour' : 'hours'}`)
  return out
}
