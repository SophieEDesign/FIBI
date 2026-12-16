import { coverForExperience } from '@/lib/discover/editorial-images'
import { isExperienceCategory, type ExperienceCategory } from '@/lib/discover/types'

/**
 * Image for a place on a public board.
 * Approved directory boards omit user screenshots; many seeded places also lack
 * experience_media — fall back to the same editorial covers Discover uses.
 */
export function boardPlaceImageSrc(item: {
  screenshot_url?: string | null
  thumbnail_url?: string | null
  experience_slug?: string | null
  category?: string | null
  title?: string | null
  place_name?: string | null
}): string {
  const direct = item.screenshot_url || item.thumbnail_url
  if (direct) return direct

  const category: ExperienceCategory =
    item.category && isExperienceCategory(item.category) ? item.category : 'experience'

  return coverForExperience({
    id: item.experience_slug || '',
    category,
    title: item.title || item.place_name || 'Place',
  }).src
}
