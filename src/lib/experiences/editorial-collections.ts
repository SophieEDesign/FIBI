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
    end_date?: string | null
    schedule_type: string
  }) => boolean
}

const RELAX_GARDEN_SLUGS = new Set([
  'kew-gardens',
  'lost-gardens-of-heligan',
  'abbotsbury-subtropical-gardens',
  'sir-harold-hillier-gardens',
  'exbury-gardens-and-steam-railway',
])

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

const NORTH_WALES_REGIONS = new Set([
  'gwynedd',
  'conwy',
  'anglesey',
  'isle of anglesey',
  'ynys mon',
  'ynys môn',
  'denbighshire',
  'flintshire',
  'wrexham',
  'north wales',
  'eryri',
  'snowdonia',
])

const NORTH_WALES_SLUGS = new Set([
  'snowdonia-walk',
  'portmeirion',
  'bodnant-garden',
  'south-stack',
  'zip-world-penrhyn-quarry',
  'beddgelert-and-aberglaslyn-pass',
  'llynnau-mymbyr',
  'llyn-crafnant',
  'fairy-glen-betws-y-coed',
  'porthdinllaen',
  'ynys-llanddwyn',
  'cwm-idwal',
  'llyn-geirionydd',
])

const SCOTLAND_REGIONS = new Set([
  'scotland',
  'edinburgh',
  'glasgow',
  'highland',
  'highlands',
  'argyll',
  'argyll and bute',
  'fife',
  'perthshire',
  'perth and kinross',
  'stirling',
  'scottish borders',
  'orkney',
  'shetland',
  'isle of skye',
  'inverness',
  'lochaber',
  'cairngorms',
])

const SCOTLAND_SLUGS = new Set([
  'edinburgh-weekend',
  'edinburgh-fringe',
  'edinburgh-royal-botanic-garden',
  'kelvingrove-art-gallery-and-museum',
  'isle-of-skye',
  'glencoe',
  'urquhart-castle',
  'stirling-castle',
  'st-andrews',
  'glenfinnan-viaduct',
  'loch-lomond',
  'cairngorms',
])

const GARDEN_SLUGS = new Set([
  'kew-gardens',
  'lost-gardens-of-heligan',
  'abbotsbury-subtropical-gardens',
  'sir-harold-hillier-gardens',
  'exbury-gardens-and-steam-railway',
  'alnwick-garden',
  'bodnant-garden',
  'edinburgh-royal-botanic-garden',
  'stourhead',
  'blenheim-palace',
  'fountains-abbey',
  'eden-project',
  'the-newt-in-somerset',
])

const SLOW_WEEKEND_SLUGS = new Set([
  'cotswolds-village',
  'lake-district-weekend',
  'bath-weekend',
  'lacock-village',
  'avebury',
  'new-forest',
  'kielder-observatory',
  'thermae-bath-spa',
])

function hasTag(tags: string[], needle: string): boolean {
  const n = needle.toLowerCase()
  return tags.some((t) => t.toLowerCase() === n || t.toLowerCase().includes(n))
}

function regionKey(region: string | null): string {
  return (region || '').toLowerCase().trim()
}

function isStay(category: string): boolean {
  return category === 'places_to_stay'
}

/** Drop festivals and events whose last day has already passed. */
export function isPastEditorialEvent(exp: {
  category: string
  start_date: string | null
  end_date?: string | null
}, today = new Date().toISOString().slice(0, 10)): boolean {
  if (exp.category !== 'festival' && exp.category !== 'event') return false
  const lastDay = exp.end_date || exp.start_date
  return Boolean(lastDay && lastDay < today)
}

export const EDITORIAL_COLLECTIONS: EditorialCollectionDef[] = [
  {
    slug: 'hampshire-adventures',
    name: 'Hampshire adventures',
    description: 'Days out and events across Hampshire, from coast to countryside.',
    matches: (exp) => (exp.region || '').toLowerCase() === 'hampshire',
  },
  {
    slug: 'discover-the-dorset-coast',
    name: 'Discover Dorset',
    description: 'Coast, countryside and days out across Dorset.',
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
    name: 'Places across Europe',
    description: 'Famous sights and quieter corners, from Barcelona to Sintra.',
    matches: (exp) => {
      const code = (exp.country_code || '').toUpperCase()
      return !!code && code !== 'GB'
    },
  },
  {
    slug: 'a-little-time-for-yourself',
    name: 'A little time for yourself',
    description: 'Spas, gardens and quieter UK moments to restore the pace.',
    matches: (exp) => {
      if (RELAX_SLUGS.has(exp.slug) || RELAX_GARDEN_SLUGS.has(exp.slug)) return true
      if ((exp.country_code || '').toUpperCase() !== 'GB') return false
      return (
        hasTag(exp.tags, 'spa') ||
        hasTag(exp.tags, 'relaxation') ||
        hasTag(exp.tags, 'wellness') ||
        hasTag(exp.tags, 'stargazing') ||
        hasTag(exp.tags, 'garden')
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
  {
    slug: 'north-wales-escapes',
    name: 'North Wales escapes',
    description: 'Lakes, coast and quiet corners across North Wales, including places from the hidden-gems guide.',
    matches: (exp) => {
      if (isStay(exp.category)) return false
      if (NORTH_WALES_SLUGS.has(exp.slug)) return true
      return NORTH_WALES_REGIONS.has(regionKey(exp.region))
    },
  },
  {
    slug: 'scotland-escapes',
    name: 'Scotland escapes',
    description: 'Cities, glens and island coast, from Edinburgh to Skye.',
    matches: (exp) => {
      if (isStay(exp.category)) return false
      if (exp.category === 'event' && !exp.start_date) return false
      if (SCOTLAND_SLUGS.has(exp.slug)) return true
      return SCOTLAND_REGIONS.has(regionKey(exp.region))
    },
  },
  {
    slug: 'uk-gardens-and-slow-weekends',
    name: 'UK gardens and slow weekends',
    description: 'Gardens, villages and slower UK weekends worth keeping.',
    matches: (exp) => {
      if ((exp.country_code || '').toUpperCase() !== 'GB') return false
      if (exp.slug === 'sky-garden') return false
      if (GARDEN_SLUGS.has(exp.slug) || SLOW_WEEKEND_SLUGS.has(exp.slug)) return true
      if (isStay(exp.category)) return false
      if (exp.category === 'event' || exp.category === 'festival') return false
      return hasTag(exp.tags, 'garden')
    },
  },
]
