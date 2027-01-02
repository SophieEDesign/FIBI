import { BOARD_PHOTO_CREDITS, boardImageKey } from '@/lib/board-photo-credits'
import { REPLACEMENT_COVER_CREDITS } from '@/lib/replacement-cover-credits'
import type { ApprovedDirectoryBoard } from '@/types/database'

type CoverBoard = Pick<ApprovedDirectoryBoard, 'cover_image_url' | 'public_slug'>

const PLACE_SOURCES = new Set(
  Object.entries(BOARD_PHOTO_CREDITS)
    .filter(([key, credit]) => key.startsWith('photos/') && credit.sourceUrl)
    .map(([, credit]) => credit.sourceUrl as string)
)

function sourceUrl(url: string | null | undefined): string | null {
  const key = boardImageKey(url)
  return (key && BOARD_PHOTO_CREDITS[key]?.sourceUrl) || null
}

/**
 * Whether a cover reuses a place photo.
 * Without the board's own places, any curated place photo counts.
 */
export function isDuplicateCover(cover: string | null | undefined, placeImages?: Array<string | null | undefined>): boolean {
  if (!cover) return false
  const source = sourceUrl(cover)
  if (placeImages) {
    return placeImages.some((image) => Boolean(image) && (image === cover || (source != null && sourceUrl(image) === source)))
  }
  return source != null && PLACE_SOURCES.has(source)
}

function replacementCover(slug: string): string | null {
  return REPLACEMENT_COVER_CREDITS[`covers/${slug}`] ? `/editorial/boards/${slug}.jpg` : null
}

/** The cover a public board should show, swapping out photos repeated in its list of places. */
export function boardCover(board: CoverBoard, placeImages?: Array<string | null | undefined>): string | null {
  const stored = board.cover_image_url?.trim() || null
  if (!stored) return null
  const replacement = replacementCover(board.public_slug)
  return replacement && isDuplicateCover(stored, placeImages) ? replacement : stored
}

const COVER_BY_SLUG: Record<string, string> = {
  'hampshire-adventures': '/editorial/forest.jpg',
  'discover-the-dorset-coast': '/editorial/boards/discover-the-dorset-coast.jpg',
  'cornwall-escapes': '/editorial/places/cornwall-coast.jpg',
  'rainy-day-adventures': '/editorial/family.jpg',
  'your-2027-festival-bucket-list': '/editorial/festival.jpg',
  'europe-beyond-the-obvious': '/editorial/boards/europe-beyond-the-obvious.jpg',
  'a-little-time-for-yourself': '/editorial/relax.jpg',
  'somewhere-completely-different': '/editorial/boards/somewhere-completely-different.jpg',
  'north-wales-escapes': '/editorial/boards/north-wales-escapes.jpg',
  'scotland-escapes': '/editorial/boards/scotland-escapes.jpg',
  'uk-gardens-and-slow-weekends': '/editorial/boards/uk-gardens-and-slow-weekends.jpg',
}

const COVER_FALLBACKS = [
  '/editorial/forest.jpg',
  '/editorial/places/cotswolds-bibury.jpg',
  '/editorial/places/cornwall-coast.jpg',
  '/editorial/lakes.jpg',
  '/editorial/camping.jpg',
  '/editorial/coast.jpg',
]

/** Cover for a board card, with a fitting photo when the board has none. */
export function coverForBoard(board: CoverBoard): string {
  const cover = boardCover(board)
  if (cover) return cover
  const known = COVER_BY_SLUG[board.public_slug] ?? replacementCover(board.public_slug)
  if (known) return known
  let hash = 0
  for (let i = 0; i < board.public_slug.length; i++) {
    hash = (hash + board.public_slug.charCodeAt(i) * (i + 1)) % COVER_FALLBACKS.length
  }
  return COVER_FALLBACKS[hash] || COVER_FALLBACKS[0]
}
