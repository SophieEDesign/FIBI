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
}
