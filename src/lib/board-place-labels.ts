import { formatCategoryLabel, parseCategories } from '@/lib/category-labels'
import { displayExperienceTitle } from '@/lib/utils'

const EVENT_CATEGORIES = new Set(['festival', 'event', 'concert'])

/** Card title with social, ticket-vendor and similar scrape noise removed. */
export function boardPlaceTitle(item: {
  title?: string | null
  place_name?: string | null
  url?: string | null
  description?: string | null
}): string {
  return displayExperienceTitle(item)
}

/** Human label for a saved-item or experience category. */
export function boardCategoryLabel(category: string | null | undefined): string | undefined {
  const [value] = parseCategories(category)
  if (!value || value.toLowerCase() === 'other') return undefined
  const label = formatCategoryLabel(value)
  if (!label) return undefined
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function isBoardEventCategory(category: string | null | undefined): boolean {
  return parseCategories(category).some((value) => EVENT_CATEGORIES.has(value.toLowerCase()))
}
