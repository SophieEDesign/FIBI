import { existsSync, readdirSync } from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { publicAuthHref } from '@/lib/auth-redirect'
import { boardCover, coverForBoard, isDuplicateCover } from '@/lib/board-cover'
import { boardPhotoCredits } from '@/lib/board-photo-credits'
import { boardRegions, featuredBadgeIds, REGION_BY_SLUG } from '@/lib/discover/board-regions'
import { REPLACEMENT_COVER_CREDITS } from '@/lib/replacement-cover-credits'

const stored = (key: string) => `https://example.supabase.co/storage/v1/object/public/screenshots/owner/board-images/${key}.jpg`

describe('board covers', () => {
  it('spots a cover that repeats a place photo', () => {
    const cover = stored('heroes/cornwall-escapes')
    expect(isDuplicateCover(cover)).toBe(true)
    expect(isDuplicateCover(cover, [stored('photos/st-michael-s-mount')])).toBe(true)
    expect(isDuplicateCover(cover, [stored('photos/minack-theatre')])).toBe(false)
    expect(isDuplicateCover(stored('heroes/rainy-day-adventures'))).toBe(false)
    expect(isDuplicateCover(stored('heroes/hampshire-adventures'))).toBe(false)
  })

  it('swaps in a credited replacement and leaves distinct covers alone', () => {
    const board = { public_slug: 'cornwall-escapes', cover_image_url: stored('heroes/cornwall-escapes') }
    const cover = coverForBoard(board)
    expect(cover).toBe('/editorial/boards/cornwall-escapes.jpg')
    expect(isDuplicateCover(cover)).toBe(false)
    expect(boardPhotoCredits([cover]).photos[0]?.label).toBe('Minack Theatre (cover)')
    expect(boardPhotoCredits([`https://www.fibi.world${cover}`]).photos).toHaveLength(1)

    const custom = 'https://example.com/mine.jpg'
    expect(boardCover({ ...board, cover_image_url: custom })).toBe(custom)
    expect(boardCover({ ...board, cover_image_url: null })).toBeNull()
  })

  it('gives every repeated seeded cover its own replacement file', () => {
    for (const file of readdirSync('scripts/board-images/heroes')) {
      const slug = file.replace('.jpg', '')
      const original = stored(`heroes/${slug}`)
      if (isDuplicateCover(original)) {
        expect(coverForBoard({ public_slug: slug, cover_image_url: original }), slug).toBe(`/editorial/boards/${file}`)
      }
    }
    for (const key of Object.keys(REPLACEMENT_COVER_CREDITS)) {
      expect(existsSync(path.join('public/editorial/boards', `${key.slice('covers/'.length)}.jpg`))).toBe(true)
    }
  })

  it('has a real fallback for every known board', () => {
    for (const slug of [...Object.keys(REGION_BY_SLUG), 'somewhere-new']) {
      const cover = coverForBoard({ public_slug: slug, cover_image_url: null })
      expect(existsSync(path.join('public', cover)), cover).toBe(true)
    }
  })
})

describe('collection filters', () => {
  it('limits Featured to the first two flagged boards', () => {
    const boards = [false, true, true, true].map((directory_featured, i) => ({ id: `b${i}`, directory_featured }))
    expect([...featuredBadgeIds(boards)]).toEqual(['b1', 'b2'])
  })

  it('lists only the regions present', () => {
    expect(boardRegions([{ public_slug: 'rainy-day-adventures' }, { public_slug: 'unknown' }, { public_slug: 'cornwall-escapes' }])).toEqual([
      { slug: 'indoor-days-out', label: 'Indoor days out' },
      { slug: 'cornwall', label: 'Cornwall' },
    ])
  })

  it('builds safe sign-in redirects', () => {
    expect(publicAuthHref('/login', '/collections', '/app/calendar')).toBe('/login?redirect=%2Fapp%2Fcalendar')
    expect(publicAuthHref('/signup', '/collections', 'https://evil.test')).toBe('/signup')
  })
})
