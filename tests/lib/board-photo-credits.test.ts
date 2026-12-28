import { readdirSync } from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import {
  BOARD_PHOTO_CREDITS,
  boardPhotoCredits,
  editorialPlaceImageKey,
  isSeededBoardImage,
} from '@/lib/board-photo-credits'
import { boardPlaceMapThumb } from '@/lib/board-place-image'
import { EDITORIAL_BOARD_MAPS } from '@/lib/editorial-board-photo-credits'

const base = 'https://example.supabase.co/storage/v1/object/public/screenshots/owner'

describe('board photo credits', () => {
  it('has a credit for every seeded photo and cover', () => {
    for (const dir of ['photos', 'heroes']) {
      const files = readdirSync(path.resolve('scripts/board-images', dir)).filter((f) => f.endsWith('.jpg'))
      for (const file of files) {
        expect(BOARD_PHOTO_CREDITS[`${dir}/${file.replace('.jpg', '')}`], file).toBeDefined()
      }
    }
  })

  it('finds credits and map thumbnails from stored URLs', () => {
    const result = boardPhotoCredits([
      `${base}/board-images/photos/kaffeine.jpg`,
      `${base}/board-images/maps/jolene.jpg`,
      `${base}/thumbs/other.png`,
      null,
    ])
    expect(result.photos.map((p) => p.label)).toEqual(['Kaffeine'])
    expect(result.hasMaps).toBe(true)
    expect(isSeededBoardImage(`${base}/thumbs/other.png`)).toBe(false)
  })

  it('finds editorial place photos and map images', () => {
    expect(editorialPlaceImageKey('alhambra')).toBe('photos/alhambra')
    expect(editorialPlaceImageKey('kaffeine')).toBeNull()
    const maps = readdirSync(path.resolve('scripts/board-images/maps'))
    for (const slug of EDITORIAL_BOARD_MAPS) {
      expect(editorialPlaceImageKey(slug)).toBe(`maps/${slug}`)
      expect(maps).toContain(`${slug}.jpg`)
    }
  })

  it('uses a map around places without a photo of their own', () => {
    const place = { category: 'attraction', latitude: 50.5, longitude: -1.4 }
    const thumb = boardPlaceMapThumb(place)
    expect(thumb?.tiles.length).toBeGreaterThan(0)
    expect(boardPlaceMapThumb({ ...place, thumbnail_url: 'https://example.com/a.jpg' })).toBeNull()
    expect(boardPlaceMapThumb({ ...place, experience_slug: 'durdle-door' })).toBeNull()
    expect(boardPlaceMapThumb({ ...place, latitude: null })).toBeNull()
  })
})
