import { describe, expect, it } from 'vitest'
import {
  cleanDisplayText,
  cleanOGTitle,
  decodeHtmlEntities,
  displayCaption,
  displayExperienceTitle,
  savedFromLabel,
  isGenericOgTitle,
} from '@/lib/utils'

describe('title cleanup for social imports', () => {
  it('decodes common and numeric HTML entities', () => {
    expect(decodeHtmlEntities('Caf&#233; &amp; &#8217;coast&#8217;')).toBe("Café & ’coast’")
    expect(decodeHtmlEntities('&raquo; Durdle Door')).toBe('» Durdle Door')
    expect(decodeHtmlEntities('Home &#032;&#047;&#032; Visit')).toBe('Home  /  Visit')
  })

  it('cleans scraped display text', () => {
    expect(cleanDisplayText('Home &#032;&#047;&#032; Visit &#032;&#047;&#032; Places')).toBe(
      'Home / Visit / Places'
    )
    expect(cleanOGTitle('&raquo; Durdle Door')).toBe('» Durdle Door')
  })

  it('rejects TikTok shell titles', () => {
    expect(isGenericOgTitle('TikTok – Make Your Day')).toBe(true)
    expect(isGenericOgTitle(cleanOGTitle('TikTok - Make Your Day'))).toBe(true)
  })

  it('shortens caption-length titles', () => {
    const long =
      'Spent the whole afternoon wandering the harbour then found this tiny seafood shack with the best prawns of the trip and a sunset that made everyone stop talking.'
    const cleaned = cleanOGTitle(long)
    expect(cleaned).toBeTruthy()
    expect(cleaned!.length).toBeLessThanOrEqual(95)
  })

  it('prefers place name over shell title for display', () => {
    expect(
      displayExperienceTitle({
        title: 'TikTok – Make Your Day',
        place_name: 'Durdle Door',
        url: 'https://www.tiktok.com/@x/video/1',
      })
    ).toBe('Durdle Door')
  })
})

describe('scraped title and caption cleanup', () => {
  it('strips social stats and TikTok branding', () => {
    expect(cleanOGTitle('67K views · 5.5K reactions | Cascade Trail')).toBe('Cascade Trail')
    expect(cleanOGTitle('1.2M likes · 3,400 comments · Best brunch in Bath')).toBe('Best brunch in Bath')
    expect(cleanOGTitle('Hidden beach - TikTok - Make Your Day')).toBe('Hidden beach')
    expect(isGenericOgTitle(cleanOGTitle('TikTok - Make Your Day'))).toBe(true)
  })

  it('drops repeated and vendor segments', () => {
    expect(cleanOGTitle('Sagrada Família - Official ticket vendors - Sagrada Familia')).toBe('Sagrada Família')
    expect(cleanOGTitle('Tower of London | Official Site')).toBe('Tower of London')
    expect(cleanOGTitle('Paris - London')).toBe('Paris - London')
  })

  it('falls back from generic titles to the place, caption or source', () => {
    const url = 'https://www.facebook.com/share/r/abc'
    const title = 'Experience from facebook.com'
    expect(displayExperienceTitle({ title, place_name: 'Hafren Forest', description: 'A lovely walk.', url })).toBe(
      'Hafren Forest'
    )
    expect(
      displayExperienceTitle({ title, description: '✨ #walk #wales Cascade waterfall in Wales. So good!', url })
    ).toBe('Cascade waterfall in Wales')
    expect(displayExperienceTitle({ title, description: '#wales #travel', url })).toBe('Saved from Facebook')
    expect(displayExperienceTitle({ title: 'Experience from vm.tiktok.com', url: 'https://vm.tiktok.com/abc' })).toBe(
      'Saved from TikTok'
    )
    expect(savedFromLabel('https://www.zipworld.co.uk/')).toBe('Saved from Zipworld')
  })

  it('removes hashtag blocks from captions', () => {
    expect(displayCaption('Sunset at the pier #summer #beach #vibes')).toBe('Sunset at the pier')
    expect(displayCaption('Sunset at the pier #summer')).toBe('Sunset at the pier')
    expect(displayCaption('Meet at #1 spot today')).toBe('Meet at #1 spot today')
    expect(displayCaption('#travel #paris')).toBe('')
    expect(displayExperienceTitle({ title: 'Hidden bakery #london #food', url: 'https://tiktok.com/x' })).toBe(
      'Hidden bakery'
    )
  })
})
