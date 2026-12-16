/**
 * Returns a proxied image URL for CDNs that block direct access (e.g. Facebook/Instagram).
 * Use for <img src> so preview images load instead of 403.
 */

/** Decode common HTML entities in URLs without using the DOM (avoids XSS via innerHTML). */
export function decodeHtmlEntitiesInUrl(url: string): string {
  return url
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&#x0*27;/gi, "'")
}

export function getProxiedImageUrl(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const decoded = decodeHtmlEntitiesInUrl(url)
    const parsed = new URL(decoded)
    const host = parsed.hostname.toLowerCase()
    const needsProxy =
      host.includes('fbcdn.net') ||
      host.includes('cdninstagram.com') ||
      (host.includes('instagram.com') && decoded.includes('/p/')) ||
      (host.includes('facebook.com') && decoded.includes('/photos/')) ||
      host.includes('tiktokcdn') ||
      (host.includes('tiktok.com') && decoded.includes('/obj/'))
    if (needsProxy) return `/api/image-proxy?url=${encodeURIComponent(decoded)}`
    return decoded
  } catch {
    return url
  }
}
