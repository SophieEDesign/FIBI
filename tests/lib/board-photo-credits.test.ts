import { readdirSync } from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { BOARD_PHOTO_CREDITS, boardPhotoCredits, isSeededBoardImage } from '@/lib/board-photo-credits'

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
})
