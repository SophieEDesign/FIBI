import { describe, expect, it } from 'vitest'
import {
  buildEmailModules,
  buildInstagramPack,
  buildPinterestPack,
  buildSeoGuideDraft,
} from '@/lib/experiences/marketing-copy'

const base = {
  id: '1',
  slug: 'beaulieu-national-motor-museum',
  name: 'Beaulieu National Motor Museum',
  summary: 'Explore motoring history and the grounds.',
  description: 'Longer editorial description.',
  city: 'Beaulieu',
  region: 'Hampshire',
  country: 'United Kingdom',
  tags: ['heritage', 'family'],
  price_status: 'estimated',
  official_url: 'https://www.beaulieu.co.uk/',
  seo_title: null,
  seo_description: null,
  image_alt_candidate: 'Vintage cars',
  media: [{ image_url: 'https://example.com/car.jpg', alt_text: 'Cars' }],
}

describe('marketing copy packs', () => {
  it('builds calm Instagram caption without inventing prices', () => {
    const pack = buildInstagramPack({ ...base, price_status: 'unknown' })
    expect(pack.caption).toContain('Beaulieu')
    expect(pack.caption).toContain('Check current prices')
    expect(pack.link_sticker_url).toContain('/discover/beaulieu-national-motor-museum')
    expect(pack.hashtags).toContain('#FIBI')
  })

  it('builds Pinterest pin with destination URL', () => {
    const pack = buildPinterestPack(base)
    expect(pack.pin_title).toContain('Beaulieu')
    expect(pack.destination_url).toContain('/discover/')
    expect(pack.crop_note).toContain('2:3')
  })

  it('builds email modules with CTA', () => {
    const modules = buildEmailModules(base)
    expect(modules.some((m) => m.type === 'heading')).toBe(true)
    expect(modules.some((m) => m.type === 'button' && m.url?.includes('/discover/'))).toBe(true)
    expect(modules.some((m) => m.type === 'image')).toBe(true)
  })

  it('builds SEO guide draft fields', () => {
    const guide = buildSeoGuideDraft(base)
    expect(guide.title).toBeTruthy()
    expect(guide.seo_description.length).toBeLessThanOrEqual(160)
    expect(guide.introduction).toContain('beaulieu.co.uk')
  })
})
