import { getProxiedImageUrl } from '@/lib/image-proxy'

export type SharePreviewItem = {
  thumbnail_url?: string | null
  screenshot_url?: string | null
}

function firstNonEmpty(...values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    const trimmed = value?.trim()
    if (trimmed) return trimmed
  }
  return null
}

/**
 * Make a preview image URL absolute for OG/Twitter crawlers.
 * Proxied social CDN URLs become absolute `/api/image-proxy` links.
 */
export function absoluteShareImageUrl(url: string, siteUrl: string): string {
  const base = siteUrl.replace(/\/$/, '')
  const proxied = getProxiedImageUrl(url) || url
  if (proxied.startsWith('http://') || proxied.startsWith('https://')) return proxied
  if (proxied.startsWith('/')) return `${base}${proxied}`
  return proxied
}

/**
 * Shared-trip preview image:
 * 1. trip cover
 * 2. first shared item thumbnail, then its screenshot
 * 3. site hero image
 */
export function pickSharePreviewImage(opts: {
  coverImageUrl?: string | null
  items?: SharePreviewItem[] | null
  siteUrl: string
}): string {
  const siteUrl = opts.siteUrl.replace(/\/$/, '')
  const hero = `${siteUrl}/hero-image.png`
  const firstItem = opts.items?.[0]
  const chosen = firstNonEmpty(
    opts.coverImageUrl,
    firstItem?.thumbnail_url,
    firstItem?.screenshot_url
  )
  if (!chosen) return hero
  return absoluteShareImageUrl(chosen, siteUrl)
}
