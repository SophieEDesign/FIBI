import type { CatalogueItem, ExperienceCategory } from '@/lib/discover/types'

/**
 * Curated photography for editorial discovery.
 * Prefer experience_media when present. Place-accurate Wikimedia photos where we have them;
 * category fallbacks are last resort only.
 */
export type EditorialImage = {
  src: string
  alt: string
  credit: string
}

const CATEGORY_FALLBACK: Record<ExperienceCategory, EditorialImage> = {
  day_out: { src: '/editorial/coast.jpg', alt: 'Open coastline in soft light', credit: 'Unsplash' },
  attraction: { src: '/editorial/pier.jpg', alt: 'Historic buildings by the river', credit: 'Unsplash' },
  restaurant: { src: '/editorial/food.jpg', alt: 'A shared meal on a wooden table', credit: 'Unsplash' },
  activity: { src: '/editorial/surf.jpg', alt: 'Surfing on a bright sea', credit: 'Unsplash' },
  event: { src: '/editorial/festival.jpg', alt: 'A lively outdoor event', credit: 'Unsplash' },
  festival: { src: '/editorial/festival.jpg', alt: 'Festival lights and a crowd', credit: 'Unsplash' },
  concert: { src: '/editorial/concert.jpg', alt: 'A concert under stage lights', credit: 'Unsplash' },
  sport: { src: '/editorial/places/fratton-park.jpg', alt: 'A match-day stadium', credit: 'Wikimedia Commons' },
  weekend_break: { src: '/editorial/weekend.jpg', alt: 'A calm weekend stay', credit: 'Unsplash' },
  holiday: { src: '/editorial/places/cornwall-coast.jpg', alt: 'A holiday stretch of coastline', credit: 'Wikimedia Commons' },
  experience: { src: '/editorial/adventure.jpg', alt: 'An outdoor adventure', credit: 'Unsplash' },
  places_to_stay: { src: '/editorial/weekend.jpg', alt: 'A calm place to stay', credit: 'Unsplash' },
}

const BY_ID: Record<string, EditorialImage> = {
  // Place-accurate Wikimedia photos
  'durdle-door': {
    src: '/editorial/places/durdle-door.jpg',
    alt: 'Durdle Door limestone arch on the Dorset coast',
    credit: 'Lies Thru a Lens / Wikimedia Commons (CC BY 2.0)',
  },
  longleat: {
    src: '/editorial/places/longleat.jpg',
    alt: 'Longleat House and gardens in Wiltshire',
    credit: 'Peekaboopink / Wikimedia Commons (public domain)',
  },
  'bath-weekend': {
    src: '/editorial/places/bath.jpg',
    alt: 'The Great Bath at the Roman Baths, with Bath Abbey beyond',
    credit: 'Diliff / Wikimedia Commons (CC BY 2.5)',
  },
  'borough-market': {
    src: '/editorial/places/borough-market.jpg',
    alt: 'Food stalls at Borough Market in London',
    credit: 'Rob Qld / Wikimedia Commons (CC BY 2.0)',
  },
  'edinburgh-fringe': {
    src: '/editorial/places/edinburgh-fringe.jpg',
    alt: 'Crowds on the Royal Mile during the Edinburgh Festival Fringe',
    credit: 'Brad Fergie / Wikimedia Commons (CC BY-SA 3.0)',
  },
  'newquay-surf-lesson': {
    src: '/editorial/places/newquay.jpg',
    alt: 'Surfers on Fistral Beach in Newquay',
    credit: 'Brian Deegan / Wikimedia Commons (CC BY-SA 2.0)',
  },
  'brighton-seafront': {
    src: '/editorial/places/brighton-pier.jpg',
    alt: 'Brighton Palace Pier on the Sussex coast',
    credit: 'Arild Vågen / Wikimedia Commons (CC BY-SA 4.0)',
  },
  'whitby-fish-and-chips': {
    src: '/editorial/places/whitby-harbour.jpg',
    alt: 'Whitby harbour on the North Yorkshire coast',
    credit: 'derek dye / Wikimedia Commons (CC BY-SA 2.0)',
  },
  'cotswolds-village': {
    src: '/editorial/places/cotswolds-bibury.jpg',
    alt: 'Arlington Row cottages in Bibury, Cotswolds',
    credit: 'Saffron Blaze / Wikimedia Commons (CC BY-SA 3.0)',
  },
  'warner-studio-tour': {
    src: '/editorial/places/leavesden-studio.jpg',
    alt: 'A set piece from the Warner Bros. Studio Tour London',
    credit: 'Wikimedia Commons (CC licensed)',
  },
  'cornwall-week': {
    src: '/editorial/places/cornwall-coast.jpg',
    alt: 'Kynance Cove on the Cornish coast',
    credit: 'Wikimedia Commons (CC licensed)',
  },
  'winter-wonderland': {
    src: '/editorial/places/hyde-park-winter.jpg',
    alt: 'Festive lights at Hyde Park Winter Wonderland',
    credit: 'Garry Knight / Wikimedia Commons (CC BY-SA 2.0)',
  },
  'notting-hill-carnival': {
    src: '/editorial/places/notting-hill-carnival.jpg',
    alt: 'Costumes and colour at Notting Hill Carnival',
    credit: 'David Sedlecký / Wikimedia Commons (CC BY-SA 4.0)',
  },
  'fratton-park-match': {
    src: '/editorial/places/fratton-park.jpg',
    alt: 'Fratton Park football ground in Portsmouth',
    credit: 'Wikimedia Commons / Geograph (CC BY-SA)',
  },
  'disneyland-paris': {
    src: '/editorial/places/disneyland-paris.jpg',
    alt: 'Disneyland Park in Paris',
    credit: 'flightlog / Wikimedia Commons (CC BY 2.0)',
  },
  'edinburgh-weekend': {
    src: '/editorial/places/edinburgh-fringe.jpg',
    alt: "Edinburgh's Old Town during festival season",
    credit: 'Brad Fergie / Wikimedia Commons (CC BY-SA 3.0)',
  },
  'new-forest': { src: '/editorial/forest.jpg', alt: 'Sunlight through ancient woodland', credit: 'Unsplash' },
  stonehenge: {
    src: '/editorial/places/stonehenge.jpg',
    alt: 'Standing stones in open countryside',
    credit: 'Jorge Franganillo / Wikimedia Commons (CC BY 4.0)',
  },
  'lake-district-weekend': { src: '/editorial/lakes.jpg', alt: 'A still lake among mountains', credit: 'Unsplash' },
  'pembrokeshire-camping': { src: '/editorial/camping.jpg', alt: 'Camping under open skies', credit: 'Unsplash' },
  'snowdonia-walk': { src: '/editorial/adventure.jpg', alt: 'A mountain path above the clouds', credit: 'Unsplash' },
  'eden-project': { src: '/editorial/forest.jpg', alt: 'Lush planted biomes and gardens', credit: 'Unsplash' },
  'o2-concert': { src: '/editorial/concert.jpg', alt: 'A big arena concert', credit: 'Unsplash' },
}

/** A photo of this exact place, when we know one. */
export function placePhotoForExperience(id: string | null | undefined): string | null {
  const image = id ? BY_ID[id] : undefined
  return image?.src.startsWith('/editorial/places/') ? image.src : null
}

export function coverForExperience(item: Pick<CatalogueItem, 'id' | 'category' | 'title' | 'media'>): EditorialImage {
  const media = item.media?.[0]
  if (media?.image_url) {
    return {
      src: media.image_url,
      alt: media.alt_text || item.title,
      credit: media.attribution_text || media.photographer_name || media.source_name || 'FIBI',
    }
  }
  return BY_ID[item.id] ?? CATEGORY_FALLBACK[item.category] ?? CATEGORY_FALLBACK.experience
}

export const MOOD_TILES: Array<{
  id: string
  title: string
  href: string
  image: EditorialImage
}> = [
  {
    id: 'unwind',
    title: 'Unwind',
    href: '/discover?category=day_out&stay=day',
    image: { src: '/editorial/relax.jpg', alt: 'A quiet moment outdoors', credit: 'Unsplash' },
  },
  {
    id: 'adventure',
    title: 'Adventure',
    href: '/discover?category=activity',
    image: { src: '/editorial/adventure.jpg', alt: 'A mountain adventure', credit: 'Unsplash' },
  },
  {
    id: 'indulge',
    title: 'Indulge',
    href: '/discover?category=restaurant',
    image: { src: '/editorial/food.jpg', alt: 'A memorable meal', credit: 'Unsplash' },
  },
  {
    id: 'celebrate',
    title: 'Celebrate',
    href: '/discover?category=festival',
    image: { src: '/editorial/celebrate.jpg', alt: 'A celebration under falling confetti', credit: 'Unsplash' },
  },
  {
    id: 'escape',
    title: 'Escape',
    href: '/discover?stay=overnight',
    image: { src: '/editorial/weekend.jpg', alt: 'A peaceful weekend escape', credit: 'Unsplash' },
  },
]

export const SEASON_TILES: Array<{
  id: string
  title: string
  href: string
  image: EditorialImage
}> = [
  {
    id: 'winter',
    title: 'Winter experiences',
    href: '/discover?season=winter',
    image: {
      src: '/editorial/places/hyde-park-winter.jpg',
      alt: 'Festive lights on a winter evening',
      credit: 'Garry Knight / Wikimedia Commons (CC BY-SA 2.0)',
    },
  },
  {
    id: 'festival',
    title: 'Festival season',
    href: '/discover?category=festival',
    image: BY_ID['notting-hill-carnival'],
  },
  {
    id: 'spring',
    title: 'Spring escapes',
    href: '/discover?season=spring',
    image: {
      src: '/editorial/places/spring-blossom.jpg',
      alt: 'Spring blossom beside a garden path',
      credit: 'Colin Smith / Wikimedia Commons (CC BY-SA 2.0)',
    },
  },
  {
    id: 'summer',
    title: 'Summer dreaming',
    href: '/discover?season=summer',
    image: {
      src: '/editorial/places/cornwall-coast.jpg',
      alt: 'Long summer days by the water',
      credit: 'Wikimedia Commons (CC licensed)',
    },
  },
]

export const ADVENTURE_PANELS: Array<{
  id: string
  title: string
  body: string
  href: string
  image: EditorialImage
}> = [
  {
    id: 'hidden',
    title: 'Discover hidden gems',
    body: 'Somewhere you never knew existed.',
    href: '/travel-guides',
    image: {
      src: '/editorial/places/hidden-gems-village.jpg',
      alt: 'A quiet Cotswolds village waiting to be found',
      credit: 'Saffron Blaze / Wikimedia Commons (CC BY-SA 3.0)',
    },
  },
  {
    id: 'memories',
    title: 'Make some memories',
    body: 'Festivals, concerts and events.',
    href: '/discover?category=festival',
    image: { src: '/editorial/festival.jpg', alt: 'A night of shared celebration', credit: 'Unsplash' },
  },
  {
    id: 'weekend',
    title: 'Escape for the weekend',
    body: 'A little break from everyday life.',
    href: '/discover?stay=overnight',
    image: { src: '/editorial/forest.jpg', alt: 'A quiet forest path for a weekend away', credit: 'Unsplash' },
  },
  {
    id: 'new',
    title: 'Try something new',
    body: 'Experiences for everyone.',
    href: '/discover?category=activity',
    image: { src: '/editorial/surf.jpg', alt: 'Trying something new outdoors', credit: 'Unsplash' },
  },
]

/** Experiences shown in the homepage hero. */
export const HERO_IDS = [
  'durdle-door',
  'bath-weekend',
  'newquay-surf-lesson',
  'borough-market',
  'lake-district-weekend',
  'longleat',
] as const

/** Two files holding the same photo. */
const SAME_PHOTO: Record<string, string> = {
  '/editorial/places/hidden-gems-village.jpg': '/editorial/places/cotswolds-bibury.jpg',
}

function photoKey(src: string): string {
  return SAME_PHOTO[src] ?? src
}

/** Homepage teasers that avoid the hero and any photo already on the page. */
export function pickHomepageTeasers(items: CatalogueItem[], count = 6): CatalogueItem[] {
  const heroIds = new Set<string>(HERO_IDS)
  const candidates = items.filter((item) => !heroIds.has(item.id))
  const ordered = [...candidates.filter((i) => i.featured), ...candidates.filter((i) => !i.featured)]

  const used = new Set<string>(
    [...MOOD_TILES, ...SEASON_TILES, ...ADVENTURE_PANELS].map((tile) => photoKey(tile.image.src))
  )
  for (const id of HERO_IDS) {
    const image = BY_ID[id]
    if (image) used.add(photoKey(image.src))
  }

  const picked: CatalogueItem[] = []
  const repeats: CatalogueItem[] = []
  for (const item of ordered) {
    const key = photoKey(coverForExperience(item).src)
    if (used.has(key)) {
      repeats.push(item)
      continue
    }
    used.add(key)
    picked.push(item)
    if (picked.length === count) return picked
  }
  return [...picked, ...repeats].slice(0, count)
}
