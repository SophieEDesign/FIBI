/**
 * Seed rules for FIBI editorial collections (Content Studio).
 */

export type EditorialCollectionDef = {
  slug: string
  name: string
  description: string
  /** Return true if this experience belongs in the collection. */
  matches: (exp: {
    slug: string
    region: string | null
    city: string | null
    country_code: string | null
    category: string
    tags: string[]
    start_date: string | null
    schedule_type: string
  }) => boolean
}

const DORSET_COAST_SLUGS = new Set([
  'durdle-door',
  'old-harry-rocks',
  'tyneham-village',
  'lulworth-cove',
  'chesil-beach',
  'portland-bill',
  'swanage',
  'kimmeridge',
])

const CORNWALL_SLUGS = new Set([
  'eden-project',
  'lost-gardens-of-heligan',
  'minack-theatre',
  'st-michaels-mount',
  'tintagel',
  'newquay-surf-lesson',
  'land-s-end',
  'padstow',
])

const RELAX_SLUGS = new Set([
  'thermae-bath-spa',
  'therme-bucuresti',
  'therme-bucurești',
  'kielder-observatory',
  'rowan-tree-spa',
])

const DIFFERENT_SLUGS = new Set([
  'caminito-del-rey',
  'alhambra',
  'sintra',
  'monet-s-garden',
  'monets-garden',
  'keukenhof',
  'sagrada-familia',
  'sagrada-família',
  'puzzlewood',
  'south-stack',
  'cheddar-gorge',
])

function hasTag(tags: string[], needle: string): boolean {
  const n = needle.toLowerCase()
  return tags.some((t) => t.toLowerCase() === n || t.toLowerCase().includes(n))
}

export const EDITORIAL_COLLECTIONS: EditorialCollectionDef[] = [
  {
    slug: 'hampshire-adventures',
    name: 'Hampshire adventures',
    description: 'Days out and places to keep across Hampshire — from coast to countryside.',
    matches: (exp) => (exp.region || '').toLowerCase() === 'hampshire',
  },
  {
    slug: 'discover-the-dorset-coast',
    name: 'Discover the Dorset coast',
    description: 'Cliffs, villages and quiet stretches along the Dorset shore.',
    matches: (exp) => {
      const region = (exp.region || '').toLowerCase()
      if (region === 'dorset') return true
      if (DORSET_COAST_SLUGS.has(exp.slug)) return true
      return hasTag(exp.tags, 'coast') && region.includes('dorset')
    },
  },
  {
    slug: 'your-2027-festival-bucket-list',
    name: 'Your 2027 festival bucket list',
    description: 'Festivals and events with sourced 2027 dates — check tickets before you plan.',
    matches: (exp) => {
      const isFest = exp.category === 'festival' || exp.category === 'event'
      if (!isFest) return false
      if (exp.start_date && exp.start_date.startsWith('2027')) return true
      return false
    },
  },
  {
    slug: 'rainy-day-adventures',
    name: 'Rainy-day adventures',
    description: 'Indoor and covered ideas for when the weather turns.',
    matches: (exp) => hasTag(exp.tags, 'rainy day'),
  },
  {
    slug: 'cornwall-escapes',
    name: 'Cornwall escapes',
    description: 'Gardens, coast and quiet corners across Cornwall.',
    matches: (exp) => {
      const region = (exp.region || '').toLowerCase()
      if (region === 'cornwall') return true
      return CORNWALL_SLUGS.has(exp.slug)
    },
  },
  {
    slug: 'europe-beyond-the-obvious',
    name: 'Europe beyond the obvious',
    description: 'Inspiration further afield — still calm, still considered.',
    matches: (exp) => {
      const code = (exp.country_code || '').toUpperCase()
      return !!code && code !== 'GB'
    },
  },
  {
    slug: 'a-little-time-for-yourself',
    name: 'A little time for yourself',
    description: 'Spas, gardens and quieter moments to restore the pace.',
    matches: (exp) => {
      if (RELAX_SLUGS.has(exp.slug)) return true
      return (
        hasTag(exp.tags, 'spa') ||
        hasTag(exp.tags, 'relaxation') ||
        hasTag(exp.tags, 'wellness') ||
        hasTag(exp.tags, 'stargazing')
      )
    },
  },
  {
    slug: 'somewhere-completely-different',
    name: 'Somewhere completely different',
    description: 'Standout places that feel a world apart from the everyday.',
    matches: (exp) => {
      if (DIFFERENT_SLUGS.has(exp.slug)) return true
      return hasTag(exp.tags, 'bucket list') || hasTag(exp.tags, 'unique')
    },
  },
]
