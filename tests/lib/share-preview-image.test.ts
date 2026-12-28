import { describe, expect, it } from 'vitest'
import {
  absoluteShareImageUrl,
  pickSharePreviewImage,
} from '@/lib/share-preview-image'

const siteUrl = 'https://fibi.world'

describe('pickSharePreviewImage', () => {
  it('prefers the trip cover image', () => {
    expect(
      pickSharePreviewImage({
        coverImageUrl: 'https://cdn.example.com/cover.jpg',
        items: [{ thumbnail_url: 'https://cdn.example.com/place.jpg' }],
        siteUrl,
      })
    ).toBe('https://cdn.example.com/cover.jpg')
  })

  it('falls back to the first item thumbnail, then screenshot', () => {
    expect(
      pickSharePreviewImage({
        coverImageUrl: null,
        items: [
          {
            thumbnail_url: 'https://cdn.example.com/thumb.jpg',
            screenshot_url: 'https://cdn.example.com/shot.jpg',
          },
        ],
        siteUrl,
      })
    ).toBe('https://cdn.example.com/thumb.jpg')

    expect(
      pickSharePreviewImage({
        coverImageUrl: '  ',
        items: [{ thumbnail_url: null, screenshot_url: 'https://cdn.example.com/shot.jpg' }],
        siteUrl,
      })
    ).toBe('https://cdn.example.com/shot.jpg')
  })

  it('uses the hero image when there is no cover or place image', () => {
    expect(
      pickSharePreviewImage({
        coverImageUrl: null,
        items: [],
        siteUrl,
      })
    ).toBe('https://fibi.world/hero-image.png')
  })

  it('makes relative images absolute', () => {
    expect(absoluteShareImageUrl('/editorial/places/cornwall-coast.jpg', siteUrl)).toBe(
      'https://fibi.world/editorial/places/cornwall-coast.jpg'
    )
  })

  it('makes proxied social CDN images absolute', () => {
    const proxied = absoluteShareImageUrl(
      'https://scontent.xx.fbcdn.net/v/photo.jpg',
      siteUrl
    )
    expect(proxied.startsWith('https://fibi.world/api/image-proxy?url=')).toBe(true)
  })
})
