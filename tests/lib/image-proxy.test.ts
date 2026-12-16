import { describe, expect, it } from 'vitest'
import { decodeHtmlEntitiesInUrl, getProxiedImageUrl } from '@/lib/image-proxy'

describe('decodeHtmlEntitiesInUrl', () => {
  it('decodes &amp; without using the DOM', () => {
    expect(decodeHtmlEntitiesInUrl('https://cdn.example/x?a=1&amp;b=2')).toBe(
      'https://cdn.example/x?a=1&b=2'
    )
  })

  it('does not execute HTML when decoding', () => {
    const malicious = 'https://evil.test/<img src=x onerror=alert(1)>&amp;x=1'
    const decoded = decodeHtmlEntitiesInUrl(malicious)
    expect(decoded).toContain('&x=1')
    expect(decoded).toContain('<img')
  })
})

describe('getProxiedImageUrl', () => {
  it('proxies Facebook CDN URLs with encoded ampersands', () => {
    const url =
      'https://scontent.xx.fbcdn.net/v/t51.2885-15/123.jpg?_nc_cat=1&amp;oh=abc'
    const proxied = getProxiedImageUrl(url)
    expect(proxied).toMatch(/^\/api\/image-proxy\?url=/)
    expect(proxied).toContain(encodeURIComponent('&'))
    expect(proxied).not.toContain('&amp;')
  })

  it('returns plain https URLs unchanged when no proxy needed', () => {
    expect(getProxiedImageUrl('https://images.example.com/photo.jpg')).toBe(
      'https://images.example.com/photo.jpg'
    )
  })

  it('returns null for empty input', () => {
    expect(getProxiedImageUrl(null)).toBeNull()
    expect(getProxiedImageUrl(undefined)).toBeNull()
  })
})
