/**
 * Sample trip: the four Lisbon examples shown on the homepage.
 * Used by the landing cards and the public /sample-trip page.
 * Nothing here is stored in the database. Places only reach an account
 * when a visitor signs in and chooses to keep them.
 */

export type PhotoCredit = {
  photographer: string
  license: 'CC BY-SA 4.0' | 'CC BY-SA 2.0' | 'Public domain'
  licenseUrl?: string
  /** CC works that were cropped or otherwise altered for the card */
  altered?: 'cropped' | 'edited'
}

export type SamplePlace = {
  id: string
  name: string
  location: string
  note: string
  source: string
  image: string | null
  credit?: PhotoCredit
  latitude: number
  longitude: number
  city: string
  country: string
  /** Opens the place on Google Maps. Required because saved places need a link. */
  url: string
  category: string
  /** Day and moment in the sample itinerary */
  day: 1 | 2
  moment: string
}

export type SampleDay = {
  day: 1 | 2
  title: string
  placeIds: string[]
}

export const SAMPLE_TRIP_NAME = 'Two days in Lisbon'

// Order matches the homepage cards.
export const SAMPLE_PLACES: SamplePlace[] = [
  {
    id: 'time-out-market',
    name: 'Time Out Market',
    location: 'Cais do Sodré, Lisbon',
    note: 'Go early — the seafood counter gets busy.',
    source: 'TikTok',
    image: '/landing/time-out-market.jpg',
    credit: {
      photographer: 'Neitram',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      altered: 'cropped',
    },
    latitude: 38.70698,
    longitude: -9.14583,
    city: 'Lisbon',
    country: 'Portugal',
    url: 'https://www.google.com/maps/search/?api=1&query=Time+Out+Market+Lisbon',
    category: 'Food',
    day: 1,
    moment: 'Lunch',
  },
  {
    id: 'praia-da-ursa',
    name: 'Praia da Ursa',
    location: 'Sintra',
    note: 'Steep path down. Worth it at sunset.',
    source: 'Instagram',
    image: '/landing/praia-da-ursa.jpg',
    credit: {
      photographer: 'Filipemigu',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      altered: 'cropped',
    },
    latitude: 38.79675,
    longitude: -9.49993,
    city: 'Sintra',
    country: 'Portugal',
    url: 'https://www.google.com/maps/search/?api=1&query=Praia+da+Ursa+Sintra',
    category: 'Beach',
    day: 2,
    moment: 'Sunset',
  },
  {
    id: 'park-bar',
    name: 'Park Bar',
    location: 'Bairro Alto, Lisbon',
    note: 'Rooftop on a car park. Go for sunset.',
    source: 'Instagram',
    image: '/landing/park-bar.jpg',
    credit: {
      photographer: 'Vitor Oliveira',
      license: 'CC BY-SA 2.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
      altered: 'cropped',
    },
    latitude: 38.71168,
    longitude: -9.14548,
    city: 'Lisbon',
    country: 'Portugal',
    url: 'https://www.google.com/maps/search/?api=1&query=Park+Bar+Lisbon',
    category: 'Bar',
    day: 1,
    moment: 'Evening',
  },
  {
    id: 'senhora-do-monte',
    name: 'Miradouro da Senhora do Monte',
    location: 'Graça, Lisbon',
    note: 'Best view over the city, free.',
    source: 'YouTube',
    image: '/landing/senhora-do-monte.jpg',
    credit: {
      photographer: 'Reino Baptista',
      license: 'Public domain',
    },
    latitude: 38.71997,
    longitude: -9.13242,
    city: 'Lisbon',
    country: 'Portugal',
    url: 'https://www.google.com/maps/search/?api=1&query=Miradouro+da+Senhora+do+Monte+Lisbon',
    category: 'Viewpoint',
    day: 1,
    moment: 'Morning',
  },
]

export const SAMPLE_DAYS: SampleDay[] = [
  {
    day: 1,
    title: 'Lisbon on foot',
    placeIds: ['senhora-do-monte', 'time-out-market', 'park-bar'],
  },
  {
    day: 2,
    title: 'Out to the coast',
    placeIds: ['praia-da-ursa'],
  },
]

/** Places in itinerary order (day 1 then day 2). */
export function orderedSamplePlaces(): SamplePlace[] {
  return SAMPLE_DAYS.flatMap((d) =>
    d.placeIds
      .map((id) => SAMPLE_PLACES.find((p) => p.id === id))
      .filter((p): p is SamplePlace => Boolean(p))
  )
}

export function getSamplePlace(id: string | null | undefined): SamplePlace | null {
  if (!id) return null
  return SAMPLE_PLACES.find((p) => p.id === id) ?? null
}
