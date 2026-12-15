import { describe, expect, it } from 'vitest'
import {
  cleanDisplayText,
  cleanOGTitle,
  decodeHtmlEntities,
  displayExperienceTitle,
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
