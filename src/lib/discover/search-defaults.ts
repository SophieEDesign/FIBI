import { parseSeason } from '@/lib/discover/seasons'

/**
 * Starting values for the discovery search form.
 * Kept out of the component file on purpose: server pages spread these, and a value
 * exported from a client component does not arrive as real data on the server.
 */
export interface DiscoverSearchDefaults {
  from: string
  when: string
  adults: number
  /** Comma-separated ages, for example "8,5" */
  children: string
  budget: string
  category: string
  stay: string
  miles: string
  hours: string
  /** Free-text search from the homepage explorer. */
  q: string
  /** Quick filters kept when the form is sent again. */
  free?: string
  family?: string
  adultsOnly?: string
  place?: string
  season?: string
  mpg?: string
  fuel?: string
}

export const EMPTY_DEFAULTS: DiscoverSearchDefaults = {
  from: '',
  when: 'any',
  adults: 2,
  children: '',
  budget: '',
  category: '',
  stay: 'any',
  miles: '',
  hours: '',
  q: '',
  free: '',
  family: '',
  adultsOnly: '',
  place: '',
  mpg: '',
  fuel: '',
}

/** Quick filter values read from Discover search params. */
export function quickFilterDefaults(read: (key: string) => string): Pick<
  DiscoverSearchDefaults,
  'free' | 'family' | 'adultsOnly' | 'place' | 'season'
> {
  return {
    free: read('free') === '1' ? '1' : '',
    family: read('family') === '1' ? '1' : '',
    adultsOnly: read('adults_only') === '1' ? '1' : '',
    place: read('place'),
    season: parseSeason(read('season')) ?? '',
  }
}
