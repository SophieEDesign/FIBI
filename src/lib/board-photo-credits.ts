import { EDITORIAL_BOARD_MAPS, EDITORIAL_BOARD_PHOTO_CREDITS } from '@/lib/editorial-board-photo-credits'
import { REPLACEMENT_COVER_CREDITS } from '@/lib/replacement-cover-credits'

/** Credits for the curated photos on FIBI's starter and editorial boards. Seeded by scripts/seed-*-boards.ts. */
export type BoardPhotoCredit = {
  label: string
  author: string
  source: string
  sourceUrl?: string
  license: string
  licenseUrl?: string
}

const BOARD_IMAGE_PATH = /\/storage\/v1\/object\/public\/screenshots\/[^/]+\/board-images\/((?:photos|heroes|maps)\/[a-z0-9-]+)\.jpg$/

export const BOARD_PHOTO_CREDITS: Record<string, BoardPhotoCredit> = {
  ...EDITORIAL_BOARD_PHOTO_CREDITS,
  ...REPLACEMENT_COVER_CREDITS,
  "photos/dean-village": {"label": "Dean Village", "author": "Gary Campbell-Hall", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Dean_Village,_Edinburgh_(37952869852).jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "photos/calton-hill": {"label": "Calton Hill", "author": "Saffron Blaze", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Edinburgh_Calton_Hill.jpg", "license": "CC BY 3.0", "licenseUrl": "https://creativecommons.org/licenses/by/3.0"},
  "photos/lx-factory": {"label": "LX Factory", "author": "Philip Mallis", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:%27LXFactory%27_precinct_in_Lisbon,_Portugal_(55121642499).jpg", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"},
  "photos/miradouro-da-senhora-do-monte": {"label": "Miradouro da Senhora do Monte", "author": "Reino Baptista", "source": "Wikimedia Commons", "license": "Public domain"},
  "photos/time-out-market-lisboa": {"label": "Time Out Market Lisboa", "author": "Neitram", "source": "Wikimedia Commons", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"},
  "photos/trevaunance-cove": {"label": "Trevaunance Cove", "author": "Lethwas Uskis", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Trevaunance_Cove,_St.Agnes,_Cornwall_from_Wheal_Friendly.jpg", "license": "CC0", "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"},
  "photos/wheal-coates": {"label": "Wheal Coates", "author": "N p holmes", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Tin_mine_near_St_Agnes_2.JPG", "license": "CC BY-SA 3.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0"},
  "photos/chapel-porth-beach": {"label": "Chapel Porth Beach", "author": "Philip Halling", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Chapel_Porth_-_geograph.org.uk_-_2007336.jpg", "license": "CC BY-SA 2.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"},
  "photos/the-peterville-inn": {"label": "The Peterville Inn", "author": "Rob Farrow", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:St_Agnes_-_The_Peterville_Inn_-_geograph.org.uk_-_7882001.jpg", "license": "CC BY-SA 2.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"},
  "photos/st-agnes-beacon": {"label": "St Agnes Beacon", "author": "Colin Park", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:On_St_Agnes_Beacon_-_View_towards_St_Ives_-_geograph.org.uk_-_5246291.jpg", "license": "CC BY-SA 2.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"},
  "photos/toad-bakery": {"label": "Toad Bakery", "author": "Roy Katzenberg", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Toad_Bakery_44_Peckham_Road_2024-04-05.jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "photos/towpath": {"label": "Towpath", "author": "Bex Walton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Towpath_cafe_2026-04-19.jpg", "license": "CC BY 4.0", "licenseUrl": "https://creativecommons.org/licenses/by/4.0"},
  "photos/pavilion-bakery-victoria-park": {"label": "Pavilion Bakery Victoria Park", "author": "Bex Walton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Pavilion_Cafe,_Victoria_Park_-_2026-06-07.jpg", "license": "CC BY 4.0", "licenseUrl": "https://creativecommons.org/licenses/by/4.0"},
  "photos/gelupo": {"label": "Gelupo", "author": "Ewan Munro", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Gelupo_Gelateria,_Soho,_W1_(England).jpg", "license": "CC BY-SA 2.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"},
  "photos/milk": {"label": "Milk", "author": "Bex Walton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Milk,_Balham,_London,_UK_(28220076190).jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "photos/prufrock-coffee": {"label": "Prufrock Coffee", "author": "Bex Walton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Prufrock_Coffee,_London_(52347968273).jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "photos/monmouth-coffee-company": {"label": "Monmouth Coffee Company", "author": "Bex Walton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Monmouth_Coffee_2_Park_Street,_Southwark_2024-04-30.jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "photos/watchhouse-bermondsey": {"label": "WatchHouse Bermondsey", "author": "Bex Walton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:WatchHouse,_Bermondsey,_London_(51668939250).jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "photos/rosslyn-coffee-queen-victoria-street": {"label": "Rosslyn Coffee Queen Victoria Street", "author": "Bex Walton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Rosslyn_Coffee,_London_(32457411348).jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "photos/ozone-coffee-roasters": {"label": "Ozone Coffee Roasters", "author": "Bex Walton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ozone_Coffee,_London,_UK_(28500876935).jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "photos/kaffeine": {"label": "Kaffeine", "author": "Bex Walton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Kaffeine,_London,_UK_(28367409263).jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "photos/e5-bakehouse": {"label": "E5 Bakehouse", "author": "eatingeast", "source": "Flickr", "sourceUrl": "https://www.flickr.com/photos/51811984@N02/4987726559", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0/"},
  "photos/jolene": {"label": "Jolene", "author": "Bex Walton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Jolene_Colebrooke_Row,_Islington_2026-04-19.jpg", "license": "CC BY 4.0", "licenseUrl": "https://creativecommons.org/licenses/by/4.0"},
  "photos/patisserie-lisboa": {"label": "Patisserie Lisboa", "author": "Edwardx", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Patisserie_Lisboa,_Golborne_Road,_London_01.JPG", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"},
  "photos/beigel-bake": {"label": "Beigel Bake", "author": "chas B", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Beigel_Bake_Brick_Lane_London_2015-08-29.jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "photos/the-spence-bakery": {"label": "The Spence Bakery", "author": "lucyrfisher", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:The_Spence_Bakery.jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "photos/bread-ahead": {"label": "Bread Ahead", "author": "revolution540", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Bread_Ahead_(20175514823).jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "photos/udderlicious": {"label": "Udderlicious", "author": "Philafrenzy", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Udderlicious_Earlham_Street.jpg", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"},
  "photos/the-milkman": {"label": "The Milkman", "author": "Richard Webb", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cafe,_Cockburn_Street_-_geograph.org.uk_-_7347746.jpg", "license": "CC BY-SA 2.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"},
  "photos/schooners": {"label": "Schooners", "author": "Rob Farrow", "source": "Geograph", "sourceUrl": "https://www.geograph.org.uk/photo/8194546", "license": "CC BY-SA 2.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"},
  "heroes/48-hours-away-city-breaks": {"label": "Calton Hill (cover)", "author": "Saffron Blaze", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Edinburgh_Calton_Hill.jpg", "license": "CC BY 3.0", "licenseUrl": "https://creativecommons.org/licenses/by/3.0"},
  "heroes/london-neighbourhood-coffee-gems": {"label": "Monmouth Coffee Company (cover)", "author": "Bex Walton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Monmouth_Coffee_2_Park_Street,_Southwark_2024-04-30.jpg", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"},
  "heroes/london-hidden-gems-brunch-dessert": {"label": "Pavilion Bakery Victoria Park (cover)", "author": "Bex Walton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Pavilion_Cafe,_Victoria_Park_-_2026-06-07.jpg", "license": "CC BY 4.0", "licenseUrl": "https://creativecommons.org/licenses/by/4.0"},
  "heroes/london-bakeries-brunch": {"label": "Pastries (cover)", "author": "Alisa Anton", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Alisa_Anton_2016-03-12_(Unsplash).jpg", "license": "CC0", "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"},
  "heroes/cornwall-weekend-st-agnes": {"label": "Wheal Coates (cover)", "author": "Herbythyme", "source": "Wikimedia Commons", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Mine_working_on_N_Cornwall_coast_041.jpg", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"},
}

const REPLACEMENT_COVER_PATH = /^\/editorial\/boards\/([a-z0-9-]+)\.jpg$/

export function boardImageKey(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const { pathname } = new URL(url, 'https://fibi.invalid')
    const replacement = pathname.match(REPLACEMENT_COVER_PATH)?.[1]
    if (replacement) return `covers/${replacement}`
    if (!/^https?:\/\//i.test(url)) return null
    return pathname.match(BOARD_IMAGE_PATH)?.[1] ?? null
  } catch {
    return null
  }
}

/** Curated image key for an experience on an editorial board, if we have one. */
export function editorialPlaceImageKey(experienceSlug: string): string | null {
  const photo = `photos/${experienceSlug}`
  if (EDITORIAL_BOARD_PHOTO_CREDITS[photo]) return photo
  return EDITORIAL_BOARD_MAPS.has(experienceSlug) ? `maps/${experienceSlug}` : null
}

export function boardImagePath(ownerId: string, key: string): string {
  return `${ownerId}/board-images/${key}.jpg`
}

export function isSeededBoardImage(url: string | null | undefined): boolean {
  return boardImageKey(url) !== null
}

/** Credits for whichever curated photos and map thumbnails a board is showing. */
export function boardPhotoCredits(urls: Array<string | null | undefined>): {
  photos: Array<BoardPhotoCredit & { key: string }>
  hasMaps: boolean
} {
  const keys = [...new Set(urls.map(boardImageKey).filter((key): key is string => Boolean(key)))]
  return {
    photos: keys.flatMap((key) => (BOARD_PHOTO_CREDITS[key] ? [{ key, ...BOARD_PHOTO_CREDITS[key] }] : [])),
    hasMaps: keys.some((key) => key.startsWith('maps/')),
  }
}
