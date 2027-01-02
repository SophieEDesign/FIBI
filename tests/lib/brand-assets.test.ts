import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { findBrandTripCovers, isBrandAssetBytes, isBrandAssetEtag, isBrandAssetUrl } from '@/lib/brand-assets'

describe('brand assets', () => {
  it('matches brand files by name', () => {
    expect(isBrandAssetUrl('/hero-image.png')).toBe(true)
    expect(isBrandAssetUrl('https://cdn.example.org/x/Fibi.world.png?v=2')).toBe(true)
    expect(isBrandAssetUrl('/FIBI%20Logo.png')).toBe(true)
    expect(isBrandAssetUrl('/fibi-mark.png')).toBe(true)
    expect(isBrandAssetUrl('https://example.org/icon-192.png')).toBe(false)
    expect(isBrandAssetUrl('https://www.fibi.world/icon-192.png')).toBe(true)
    expect(isBrandAssetUrl('https://example.org/beach.jpg')).toBe(false)
    expect(isBrandAssetUrl(null)).toBe(false)
  })

  it('matches copies of the real brand files', async () => {
    for (const file of ['hero-image.png', 'Fibi.world.png', 'FIBI Logo.png', 'fibi-mark.png', 'icon-192.png']) {
      const bytes = readFileSync(`public/${file}`)
      expect(isBrandAssetEtag(`"${createHash('md5').update(bytes).digest('hex')}"`)).toBe(true)
      expect(await isBrandAssetBytes(new Uint8Array(bytes).buffer)).toBe(true)
    }
    expect(await isBrandAssetBytes(new ArrayBuffer(10))).toBe(false)
  })

  it('finds renamed uploads of brand images', async () => {
    const base = 'https://abc.supabase.co/storage/v1/object/public/screenshots/u1/trip-covers'
    const supabase = {
      storage: {
        from: () => ({
          list: async () => ({
            data: [
              { name: 'a.png', metadata: { eTag: '"fd5ec388dfef79458e9d31e412de575c"' } },
              { name: 'b.png', metadata: { eTag: '"0000"' } },
            ],
          }),
        }),
      },
    }
    expect(await findBrandTripCovers(supabase as never, [`${base}/a.png`, `${base}/b.png`, null])).toEqual([
      `${base}/a.png`,
    ])
  })
})
