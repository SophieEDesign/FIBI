import type { CatalogueItem, ExperienceCategory } from '@/lib/discover/types'

/**
 * Curated, locally hosted Unsplash photography for editorial discovery.
 * Prefer experience_media when present. These are fallbacks / marketing rails only.
 */
export type EditorialImage = {
  src: string
  alt: string
  credit: string
}

const CATEGORY_FALLBACK: Record<ExperienceCategory, EditorialImage> = {
  day_out: { src: '/editorial/coast.jpg', alt: 'Open coastline in soft light', credit: 'Unsplash' },
  attraction: { src: '/editorial/stones.jpg', alt: 'Historic stones under open sky', credit: 'Unsplash' },
  restaurant: { src: '/editorial/food.jpg', alt: 'A shared meal on a wooden table', credit: 'Unsplash' },
  activity: { src: '/editorial/surf.jpg', alt: 'Surfing on a bright sea', credit: 'Unsplash' },
  event: { src: '/editorial/festival.jpg', alt: 'A lively outdoor event', credit: 'Unsplash' },
  festival: { src: '/editorial/festival.jpg', alt: 'Festival lights and a crowd', credit: 'Unsplash' },
  concert: { src: '/editorial/concert.jpg', alt: 'A concert under stage lights', credit: 'Unsplash' },
  sport: { src: '/editorial/adventure.jpg', alt: 'An outdoor sporting moment', credit: 'Unsplash' },
  weekend_break: { src: '/editorial/weekend.jpg', alt: 'A calm weekend stay', credit: 'Unsplash' },
  holiday: { src: '/editorial/summer.jpg', alt: 'A holiday stretch of coastline', credit: 'Unsplash' },
  experience: { src: '/editorial/adventure.jpg', alt: 'An outdoor adventure', credit: 'Unsplash' },
}

const BY_ID: Record<string, EditorialImage> = {
  // Homepage teasers + hero: place-accurate Wikimedia photos (not generic Unsplash stand-ins).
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
  'new-forest': { src: '/editorial/forest.jpg', alt: 'Sunlight through ancient woodland', credit: 'Unsplash' },
  'brighton-seafront': { src: '/editorial/pier.jpg', alt: 'A bright pier by the sea', credit: 'Unsplash' },
  'cotswolds-village': { src: '/editorial/village.jpg', alt: 'Honey-stone village streets', credit: 'Unsplash' },
  stonehenge: { src: '/editorial/stones.jpg', alt: 'Standing stones in open countryside', credit: 'Unsplash' },
  'warner-studio-tour': { src: '/editorial/city.jpg', alt: 'A day out with a cinematic feel', credit: 'Unsplash' },
  'whitby-fish-and-chips': { src: '/editorial/pier.jpg', alt: 'A harbour town by the sea', credit: 'Unsplash' },
  'edinburgh-weekend': { src: '/editorial/places/edinburgh-fringe.jpg', alt: 'Edinburgh’s Old Town during festival season', credit: 'Brad Fergie / Wikimedia Commons (CC BY-SA 3.0)' },
  'lake-district-weekend': { src: '/editorial/lakes.jpg', alt: 'A still lake among mountains', credit: 'Unsplash' },
  'pembrokeshire-camping': { src: '/editorial/camping.jpg', alt: 'Camping under open skies', credit: 'Unsplash' },
  'snowdonia-walk': { src: '/editorial/adventure.jpg', alt: 'A mountain path above the clouds', credit: 'Unsplash' },
  'eden-project': { src: '/editorial/forest.jpg', alt: 'Lush planted biomes and gardens', credit: 'Unsplash' },
  'cornwall-week': { src: '/editorial/summer.jpg', alt: 'A Cornish week by the sea', credit: 'Unsplash' },
  'winter-wonderland': { src: '/editorial/winter.jpg', alt: 'Festive lights on a winter evening', credit: 'Unsplash' },
  'notting-hill-carnival': { src: '/editorial/celebrate.jpg', alt: 'Colourful carnival celebrations', credit: 'Unsplash' },
  'fratton-park-match': { src: '/editorial/celebrate.jpg', alt: 'Match-day atmosphere', credit: 'Unsplash' },
  'o2-concert': { src: '/editorial/concert.jpg', alt: 'A big arena concert', credit: 'Unsplash' },
  'disneyland-paris': { src: '/editorial/family.jpg', alt: 'A family day out full of wonder', credit: 'Unsplash' },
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
    image: { src: '/editorial/celebrate.jpg', alt: 'A celebration with lights', credit: 'Unsplash' },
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
    href: '/discover?category=event',
    image: { src: '/editorial/winter.jpg', alt: 'A winter city evening', credit: 'Unsplash' },
  },
  {
    id: 'festival',
    title: 'Festival season',
    href: '/discover?category=festival',
    image: { src: '/editorial/festival.jpg', alt: 'Festival season crowds and lights', credit: 'Unsplash' },
  },
  {
    id: 'spring',
    title: 'Spring escapes',
    href: '/discover?stay=overnight',
    image: { src: '/editorial/spring.jpg', alt: 'Spring blossom and soft light', credit: 'Unsplash' },
  },
  {
    id: 'summer',
    title: 'Summer dreaming',
    href: '/discover?category=day_out',
    image: { src: '/editorial/summer.jpg', alt: 'Long summer days by the water', credit: 'Unsplash' },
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
    image: { src: '/editorial/village.jpg', alt: 'A quiet village waiting to be found', credit: 'Unsplash' },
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
    image: { src: '/editorial/weekend.jpg', alt: 'A restful weekend away', credit: 'Unsplash' },
  },
  {
    id: 'new',
    title: 'Try something new',
    body: 'Experiences for everyone.',
    href: '/discover?category=activity',
    image: { src: '/editorial/surf.jpg', alt: 'Trying something new outdoors', credit: 'Unsplash' },
  },
]
