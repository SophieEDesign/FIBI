import type { ApprovedDirectoryBoard } from '@/types/database'

/** Prefer a region label over a single tiny place name from the first saved item. */
export const REGION_BY_SLUG: Record<string, string> = {
  'hampshire-adventures': 'Hampshire',
  'discover-the-dorset-coast': 'Dorset',
  'cornwall-escapes': 'Cornwall',
  'rainy-day-adventures': 'Indoor days out',
  'your-2027-festival-bucket-list': 'UK festivals',
  'europe-beyond-the-obvious': 'Europe',
  'a-little-time-for-yourself': 'UK escapes',
  'somewhere-completely-different': 'Further afield',
  'north-wales-escapes': 'North Wales',
  'scotland-escapes': 'Scotland',
  'uk-gardens-and-slow-weekends': 'UK gardens',
}

/** Labels that describe a theme rather than one place. */
const THEMED_LABELS = new Set(['Indoor days out', 'UK festivals', 'Europe', 'UK escapes', 'Further afield', 'UK gardens'])

/** Region label used for matching: the known label, else the board's primary city. */
export function boardRegionLabel(board: Pick<ApprovedDirectoryBoard, 'public_slug' | 'primary_city'>): string | null {
  return REGION_BY_SLUG[board.public_slug] || board.primary_city?.trim() || null
}

/** The board's region when it names a real place. Themed boards return null. */
export function boardPlace(board: Pick<ApprovedDirectoryBoard, 'public_slug' | 'primary_city'>): string | null {
  const label = boardRegionLabel(board)
  return label && !THEMED_LABELS.has(label) ? label : null
}

export function isThemedBoardLabel(label: string | null | undefined): boolean {
  return Boolean(label && THEMED_LABELS.has(label))
}

export function featuredBadgeIds(boards: Array<Pick<ApprovedDirectoryBoard, 'id' | 'directory_featured'>>, limit = 2): Set<string> {
  return new Set(boards.filter((board) => board.directory_featured).slice(0, limit).map((board) => board.id))
}

export function regionSlug(label: string): string {
  return label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

/** Region filters for the boards on show, in display order. */
export function boardRegions(boards: Array<Pick<ApprovedDirectoryBoard, 'public_slug'>>): Array<{ slug: string; label: string }> {
  const regions = new Map<string, string>()
  for (const board of boards) {
    const label = REGION_BY_SLUG[board.public_slug]
    if (label && !regions.has(regionSlug(label))) regions.set(regionSlug(label), label)
  }
  return [...regions].map(([slug, label]) => ({ slug, label }))
}
