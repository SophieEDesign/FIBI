import type { CatalogueItem } from '@/lib/discover/types'

export type Season = 'winter' | 'spring' | 'summer'

export const SEASON_LABELS: Record<Season, string> = {
  winter: 'Winter',
  spring: 'Spring',
  summer: 'Summer',
}

const SEASON_MONTHS: Record<Season, number[]> = {
  winter: [12, 1, 2],
  spring: [3, 4, 5],
  summer: [6, 7, 8],
}

const SEASON_TAGS: Record<Season, string[]> = {
  winter: ['winter', 'christmas', 'festive', 'ice skating', 'snow'],
  spring: ['spring', 'blossom', 'bluebells', 'easter'],
  summer: ['summer', 'beach', 'seaside', 'surf', 'surfing', 'camping'],
}

/** Year-round experiences that suit a particular time of year. */
const CURATED_PICKS: Record<Season, Set<string>> = {
  winter: new Set([
    'winter-wonderland',
    'warner-studio-tour',
    'bath-weekend',
    'longleat',
    'eden-project',
    'borough-market',
    'edinburgh-weekend',
    'hotel-froyar',
    'disneyland-paris',
  ]),
  spring: new Set([
    'cotswolds-village',
    'new-forest',
    'lake-district-weekend',
    'eden-project',
    'longleat',
    'snowdonia-walk',
    'stonehenge',
    'pembrokeshire-camping',
  ]),
  summer: new Set([
    'durdle-door',
    'brighton-seafront',
    'newquay-surf-lesson',
    'whitby-fish-and-chips',
    'cornwall-week',
    'pembrokeshire-camping',
    'lake-district-weekend',
    'snowdonia-walk',
  ]),
}

/** Longer runs are treated as year-round rather than seasonal. */
const MAX_SEASONAL_MONTHS = 7

export function parseSeason(raw: string | null | undefined): Season | null {
  const value = raw?.trim().toLowerCase()
  return value === 'winter' || value === 'spring' || value === 'summer' ? value : null
}

function monthsBetween(start: string, end: string | null): number[] {
  const from = new Date(start)
  const to = end ? new Date(end) : from
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return []
  const first = from.getUTCFullYear() * 12 + from.getUTCMonth()
  const last = Math.max(first, to.getUTCFullYear() * 12 + to.getUTCMonth())
  const months: number[] = []
  for (let i = first; i <= Math.min(last, first + 11); i++) months.push((i % 12) + 1)
  return months
}

/** Months an experience runs, or null when it is on all year. */
function runningMonths(item: Pick<CatalogueItem, 'schedule' | 'occurrences'>): number[] | null {
  const active = (item.occurrences ?? []).filter((o) => o.status !== 'cancelled')
  if (active.length > 0) {
    const months = [...new Set(active.flatMap((o) => monthsBetween(o.start_date, o.end_date)))]
    if (months.length > 0 && months.length < 12) return months
    if (months.length === 12) return null
  }
  const { schedule } = item
  if (schedule.type === 'recurring') {
    return schedule.months.length > 0 && schedule.months.length < 12 ? schedule.months : null
  }
  if (schedule.type === 'fixed') {
    const months = monthsBetween(schedule.start, schedule.end)
    return months.length > 0 && months.length < 12 ? months : null
  }
  return null
}

function hasSeasonTag(tags: string[] | undefined, season: Season): boolean {
  return (tags ?? []).some((tag) => {
    const text = ` ${tag.toLowerCase().replace(/[_-]+/g, ' ').trim()} `
    return SEASON_TAGS[season].some((word) => text.includes(` ${word} `))
  })
}

export function matchesSeason(
  item: Pick<CatalogueItem, 'id' | 'slug' | 'tags' | 'schedule' | 'occurrences'>,
  season: Season
): boolean {
  const months = runningMonths(item)
  const seasonMonths = SEASON_MONTHS[season]
  const overlap = months ? seasonMonths.filter((m) => months.includes(m)).length : 0

  // A dated run that misses the season never belongs in it.
  if (months && overlap === 0) return false
  if (hasSeasonTag(item.tags, season)) return true
  if (CURATED_PICKS[season].has(item.slug || item.id)) return true
  if (!months || months.length > MAX_SEASONAL_MONTHS) return false
  return overlap * 2 >= seasonMonths.length || overlap * 2 >= months.length
}
