import { describe, expect, it } from 'vitest'
import {
  buildTikTokOEmbedSourceUrl,
  extractTikTokIdFromText,
  extractTikTokMetadataFromHtml,
  extractTikTokVideoId,
  isTikTokShellTitle,
  isTikTokShortLink,
  isTikTokUrl,
} from '@/lib/tiktok-oembed'

describe('tiktok-oembed helpers', () => {
  it('detects TikTok hosts including short links', () => {
    expect(isTikTokUrl('https://www.tiktok.com/@u/video/123')).toBe(true)
    expect(isTikTokUrl('https://vm.tiktok.com/ZGduXh8T9/')).toBe(true)
    expect(isTikTokUrl('https://vt.tiktok.com/ZSxabc/')).toBe(true)
    expect(isTikTokUrl('https://instagram.com/p/x')).toBe(false)
  })

  it('flags short links', () => {
    expect(isTikTokShortLink('https://vm.tiktok.com/ZGduXh8T9/')).toBe(true)
    expect(isTikTokShortLink('https://www.tiktok.com/t/ZTxxxxx/')).toBe(true)
    expect(isTikTokShortLink('https://www.tiktok.com/@u/video/123')).toBe(false)
  })

  it('extracts video ids from path and share_item_id', () => {
    expect(
      extractTikTokVideoId('https://www.tiktok.com/@user/video/7612124153478499604')
    ).toBe('7612124153478499604')
    expect(
      extractTikTokVideoId(
        'https://www.tiktok.com/@/video/7612124153478499604?share_item_id=7612124153478499604'
      )
    ).toBe('7612124153478499604')
    expect(
      extractTikTokVideoId(
        'https://www.tiktok.com/share?share_item_id=7612124153478499604'
      )
    ).toBe('7612124153478499604')
    expect(extractTikTokVideoId('https://vm.tiktok.com/ZGduXh8T9/')).toBeNull()
  })

  it('builds oEmbed-friendly source URLs', () => {
    expect(buildTikTokOEmbedSourceUrl('7612124153478499604')).toBe(
      'https://www.tiktok.com/@/video/7612124153478499604'
    )
  })

  it('reads a video id from a short-link HTML body', () => {
    const html =
      '<a href="https://www.tiktok.com/@/video/7611450861855788306?share_item_id=7611450861855788306&amp;utm_source=short_fallback">Found</a>.'
    expect(extractTikTokIdFromText(html)).toBe('7611450861855788306')
  })

  it('reads a video id from a unicode-escaped shell page', () => {
    const html = 'https://www.tiktok.com\\u002F@\\u002Fvideo\\u002F7611450861855788306'
    expect(extractTikTokIdFromText(html)).toBe('7611450861855788306')
  })

  it('reads cover and caption from hydrated video page JSON', () => {
    const payload = {
      __DEFAULT_SCOPE__: {
        'webapp.video-detail': {
          itemInfo: {
            itemStruct: {
              id: '7612124153478499604',
              desc: 'Europe’s Hidden Paradise',
              author: { uniqueId: 'fortiqos' },
              video: {
                cover: 'https://cdn.example/cover.jpg',
                originCover: 'https://cdn.example/origin.jpg',
              },
            },
          },
        },
      },
    }
    const html = `<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">${JSON.stringify(payload)}</script>`
    const result = extractTikTokMetadataFromHtml(html, 'https://www.tiktok.com/@/video/1')
    expect(result?.image).toBe('https://cdn.example/origin.jpg')
    expect(result?.title).toBe('Europe’s Hidden Paradise')
    expect(result?.author_name).toBe('fortiqos')
    expect(result?.canonical_url).toBe(
      'https://www.tiktok.com/@fortiqos/video/7612124153478499604'
    )
  })

  it('falls back to zoomCover when originCover is missing', () => {
    const payload = {
      __DEFAULT_SCOPE__: {
        'webapp.video-detail': {
          itemInfo: {
            itemStruct: {
              id: '1',
              desc: 'Zoom cover only',
              author: { uniqueId: 'x' },
              video: {
                zoomCover: { '720': 'https://cdn.example/zoom720.jpg' },
              },
            },
          },
        },
      },
    }
    const html = `<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">${JSON.stringify(payload)}</script>`
    const result = extractTikTokMetadataFromHtml(html)
    expect(result?.image).toBe('https://cdn.example/zoom720.jpg')
    expect(result?.title).toBe('Zoom cover only')
  })

  it('detects shell titles', () => {
    expect(isTikTokShellTitle('TikTok - Make Your Day')).toBe(true)
    expect(isTikTokShellTitle('#Bro #grind')).toBe(false)
  })
})
