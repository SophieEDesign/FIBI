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
