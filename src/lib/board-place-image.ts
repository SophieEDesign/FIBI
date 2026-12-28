import { hasFiniteCoords } from '@/lib/board-place-coords'
import { coverForExperience, placePhotoForExperience } from '@/lib/discover/editorial-images'
import { isExperienceCategory, type ExperienceCategory } from '@/lib/discover/types'

type PlaceImageItem = {
  screenshot_url?: string | null
  thumbnail_url?: string | null
  experience_slug?: string | null
  category?: string | null
  title?: string | null
  place_name?: string | null
}

/**
 * Image for a place on a public board.
 * Approved directory boards omit user screenshots; many seeded places also lack
 * experience_media — fall back to the same editorial covers Discover uses.
 */
export function boardPlaceImageSrc(item: PlaceImageItem): string {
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

const MAP_ZOOM = 14
const TILE = 256
export const MAP_THUMB_WINDOW = 200

export type MapThumb = { tiles: Array<{ src: string; left: number; top: number }> }

/** A small map centred on a place that has no photo of its own. */
export function boardPlaceMapThumb(
  item: PlaceImageItem & { latitude: number | null; longitude: number | null }
): MapThumb | null {
  if (item.screenshot_url || item.thumbnail_url) return null
  if (placePhotoForExperience(item.experience_slug)) return null
  if (!hasFiniteCoords(item)) return null

  const world = TILE * 2 ** MAP_ZOOM
  const lat = (Number(item.latitude) * Math.PI) / 180
  const x = ((Number(item.longitude) + 180) / 360) * world
  const y = ((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2) * world
  const left = x - MAP_THUMB_WINDOW / 2
  const top = y - MAP_THUMB_WINDOW / 2

  const tiles: MapThumb['tiles'] = []
  const max = 2 ** MAP_ZOOM
  for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + MAP_THUMB_WINDOW) / TILE); tx++) {
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + MAP_THUMB_WINDOW) / TILE); ty++) {
      if (ty < 0 || ty >= max) continue
      const wrapped = ((tx % max) + max) % max
      tiles.push({
        src: `https://tile.openstreetmap.org/${MAP_ZOOM}/${wrapped}/${ty}.png`,
        left: ((tx * TILE - left) / MAP_THUMB_WINDOW) * 100,
        top: ((ty * TILE - top) / MAP_THUMB_WINDOW) * 100,
      })
    }
  }
  return { tiles }
}
