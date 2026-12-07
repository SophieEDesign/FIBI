/**
 * TikTok oEmbed helper — TikTok no longer serves og:* tags to scrapers,
 * and short links (vm./vt./t/) do not work with oEmbed until resolved to a video ID.
 *
 * As of late Nov 2026 TikTok also stripped title / author / thumbnail_url from
 * video oEmbed responses (iframe only). Cover + caption must come from the
 * hydrated video page (`__UNIVERSAL_DATA_FOR_REHYDRATION__`).
 *
 * Server-only: uses SSRF-safe fetch. Client code should use `@/lib/tiktok-url`.
 */

import 'server-only'
import { safeFetchWithRedirects } from '@/lib/ssrf'
import { isTikTokUrl } from '@/lib/tiktok-url'
import { cleanOGTitle, decodeHtmlEntities, isGenericOgTitle } from '@/lib/utils'

export { isTikTokUrl } from '@/lib/tiktok-url'

export type TikTokOEmbedResult = {
  title: string | null
  description: string | null
  image: string | null
  author_name: string | null
  html: string | null
  /** Canonical video URL used for oEmbed (useful to persist). */
  canonical_url?: string | null
}

function extractCaptionFromHtml(html: string): string | null {
  const captionMatch =
    html.match(/<blockquote[^>]*>\s*<p[^>]*>([^<]+)<\/p>/i) ||
    html.match(/<blockquote[^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>/i) ||
    html.match(/<p[^>]*>([^<]{10,})<\/p>/i)

  if (!captionMatch?.[1]) return null
  const text = decodeHtmlEntities(captionMatch[1].replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim()
  return text || null
}

function cleanTikTokTitle(title: string): string {
  const cleaned =
    cleanOGTitle(title) ||
    decodeHtmlEntities(title)
      .replace(/^@[\w.-]+\s*[-–—]\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim()
  return cleaned
}

export function isTikTokShellTitle(title: string | null | undefined): boolean {
  if (!title) return true
  if (isGenericOgTitle(title) || isGenericOgTitle(cleanOGTitle(title))) return true
  const t = decodeHtmlEntities(title).trim().toLowerCase().replace(/\s+/g, ' ')
  return (
    t === 'tiktok' ||
    t === 'make your day' ||
    /^tiktok\s*[-–—]\s*make your day$/.test(t)
  )
}

/** Extract numeric video/photo id from path or share query params. */
export function extractTikTokVideoId(url: string): string | null {
  try {
    const parsed = new URL(url)
    const pathMatch = parsed.pathname.match(/\/(?:video|photo)\/(\d+)/)
    if (pathMatch?.[1]) return pathMatch[1]

    for (const key of ['share_item_id', 'item_id', 'id']) {
      const value = parsed.searchParams.get(key)
      if (value && /^\d{5,}$/.test(value)) return value
    }

    // Rare: id embedded in hash or path segment alone
    const bare = parsed.pathname.match(/\/(\d{10,})(?:\/|$)/)
    if (bare?.[1]) return bare[1]

    return null
  } catch {
    return null
  }
}

export function isTikTokCanonicalVideoUrl(url: string): boolean {
  return !!extractTikTokVideoId(url) && isTikTokUrl(url) && !isTikTokShortLink(url)
}

/**
 * Pull a video or photo id out of a redirect, share URL, or TikTok HTML shell.
 * Short links often hide the id in the Location header or in the small HTML body.
 */
export function extractTikTokIdFromText(text: string | null | undefined): string | null {
  if (!text) return null
  const decoded = text
    .replace(/&amp;/g, '&')
    .replace(/\\u0026/gi, '&')
    .replace(/\\u002F/gi, '/')
    .replace(/\\u003D/gi, '=')
    .replace(/\\\//g, '/')

  const path = decoded.match(/\/(?:video|photo)\/(\d{8,})/)
  if (path?.[1]) return path[1]
  const share = decoded.match(/share_item_id=(\d{8,})/)
  if (share?.[1]) return share[1]
  return null
}

export function isTikTokShortLink(url: string): boolean {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()
    if (host.startsWith('vm.') || host.startsWith('vt.')) return true
    if (parsed.pathname.startsWith('/t/')) return true
    return false
  } catch {
    return false
  }
}

/** Build a URL TikTok oEmbed accepts (empty @ is fine). */
export function buildTikTokOEmbedSourceUrl(
  videoId: string,
  kind: 'video' | 'photo' = 'video'
): string {
  return `https://www.tiktok.com/@/${kind}/${videoId}`
}

const TIKTOK_FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
}

async function readTikTokIdFromResponse(
  response: Response,
  baseUrl: string
): Promise<string | null> {
  const location = response.headers.get('location')
  if (location) {
    const fromHeader =
      extractTikTokIdFromText(location) ||
      extractTikTokVideoId(new URL(location, baseUrl).toString())
    if (fromHeader) {
      try {
        await response.body?.cancel()
      } catch {
        // ignore
      }
      return fromHeader
    }
  }

  if (response.url) {
    const fromFinal = extractTikTokVideoId(response.url)
    if (fromFinal) {
      try {
        await response.body?.cancel()
      } catch {
        // ignore
      }
      return fromFinal
    }
  }

  // Short-link responses are a tiny HTML redirect. The video page shell also
  // embeds the id even when og:image is missing. Read both.
  const text = await response.text()
  return extractTikTokIdFromText(text.slice(0, 500_000))
}

async function probeTikTokUrl(url: string): Promise<string | null> {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 8000)
  try {
    const { response, finalUrl } = await safeFetchWithRedirects(url, {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store',
      headers: TIKTOK_FETCH_HEADERS,
    })
    const fromFinal = extractTikTokVideoId(finalUrl)
    if (fromFinal) return fromFinal
    return await readTikTokIdFromResponse(response, finalUrl)
  } catch {
    return null
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * Follow short-link redirects to an oEmbed-friendly `/@/video/{id}` URL.
 * Reads the response body because some hosts hide the Location header.
 * Redirect hops are SSRF-validated.
 */
export async function resolveTikTokCanonicalUrl(url: string): Promise<string> {
  const existingId = extractTikTokVideoId(url)
  if (existingId && !isTikTokShortLink(url)) {
    return buildTikTokOEmbedSourceUrl(existingId)
  }

  const resolvedId = await probeTikTokUrl(url)
  if (resolvedId) return buildTikTokOEmbedSourceUrl(resolvedId)

  return url
}

/**
 * Normalize any TikTok URL into something oEmbed accepts.
 */
export async function normalizeTikTokUrlForOEmbed(url: string): Promise<string> {
  const id = extractTikTokVideoId(url)
  if (id) return buildTikTokOEmbedSourceUrl(id)
  return resolveTikTokCanonicalUrl(url)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Pull cover + caption from TikTok's hydrated video page when oEmbed is blocked.
 * TikTok often rate-limits oEmbed (429) but still serves itemStruct in the HTML.
 */
export function extractTikTokMetadataFromHtml(
  html: string,
  canonicalUrl?: string | null
): TikTokOEmbedResult | null {
  const match = html.match(
    /<script[^>]*id=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i
  )
  if (!match?.[1]) return null

  try {
    const data = JSON.parse(match[1]) as Record<string, unknown>
    const scope = data.__DEFAULT_SCOPE__ as Record<string, unknown> | undefined
    const detail = scope?.['webapp.video-detail'] as Record<string, unknown> | undefined
    const itemInfo = detail?.itemInfo as Record<string, unknown> | undefined
    const item = itemInfo?.itemStruct as Record<string, unknown> | undefined
    if (!item) return null

    const video = (item.video || {}) as Record<string, unknown>
    const author = (item.author || {}) as Record<string, unknown>
    const zoomCover = video.zoomCover as Record<string, unknown> | undefined
    const image =
      (typeof video.originCover === 'string' && video.originCover) ||
      (typeof zoomCover?.['720'] === 'string' && zoomCover['720']) ||
      (typeof video.cover === 'string' && video.cover) ||
      (typeof video.dynamicCover === 'string' && video.dynamicCover) ||
      null
    const description =
      typeof item.desc === 'string' ? cleanTikTokTitle(item.desc) : null
    const authorName =
      (typeof author.uniqueId === 'string' && author.uniqueId) ||
      (typeof author.nickname === 'string' && author.nickname) ||
      null

    if (!image && !description) return null

    // Prefer a real username URL when the page gave us one (better for re-fetch).
    const betterCanonical =
      authorName && item.id
        ? `https://www.tiktok.com/@${authorName}/video/${String(item.id)}`
        : canonicalUrl || null

    return {
      title: description,
      description,
      image,
      author_name: authorName,
      html: null,
      canonical_url: betterCanonical,
    }
  } catch (error) {
    console.debug('TikTok page JSON parse failed:', error)
    return null
  }
}

async function fetchTikTokPageMetadata(
  videoUrl: string
): Promise<TikTokOEmbedResult | null> {
  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 12000)
    try {
      const { response } = await safeFetchWithRedirects(videoUrl, {
        method: 'GET',
        signal: controller.signal,
        cache: 'no-store',
        headers: {
          ...TIKTOK_FETCH_HEADERS,
          'Accept-Language': 'en-US,en;q=0.9',
        },
      })
      if (!response.ok) {
        console.debug(`TikTok page fetch failed: ${response.status}`)
        return null
      }
      const html = await response.text()
      return extractTikTokMetadataFromHtml(html, videoUrl)
    } finally {
      clearTimeout(timeoutId)
    }
  } catch (error) {
    console.debug('TikTok page fetch error:', error)
    return null
  }
}

/**
 * Fetch TikTok oEmbed. Returns null on hard failure or when the payload has
 * neither title nor thumbnail (current TikTok video oEmbed: iframe only).
 * Retries once on 429 — TikTok rate-limits aggressively from cloud IPs.
 */
export async function fetchTikTokOEmbed(url: string): Promise<TikTokOEmbedResult | null> {
  const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (attempt > 0) await sleep(900)

      const response = await fetch(oembedUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/json, text/html, */*',
          'Accept-Language': 'en-US,en;q=0.9',
          Referer: 'https://www.tiktok.com/',
          Origin: 'https://www.tiktok.com',
        },
        cache: 'no-store',
      })

      if (response.status === 429) {
        console.debug('TikTok oEmbed rate limited (429)')
        continue
      }

      if (!response.ok) {
        const errorText = await response.text().catch(() => '')
        console.debug(
          `TikTok oEmbed failed: ${response.status}`,
          errorText.substring(0, 150)
        )
        return null
      }

      const data = await response.json()
      if (data.error) {
        console.debug('TikTok oEmbed returned error payload')
        return null
      }

      const captionFromHtml =
        typeof data.html === 'string' ? extractCaptionFromHtml(data.html) : null
      const titleRaw =
        typeof data.title === 'string' ? cleanTikTokTitle(data.title) : null
      const description = captionFromHtml || titleRaw || null
      const title = titleRaw || captionFromHtml || null
      const image =
        typeof data.thumbnail_url === 'string' ? data.thumbnail_url : null
      const author_name =
        typeof data.author_name === 'string' ? data.author_name : null
      const html = typeof data.html === 'string' ? data.html : null

      // New TikTok video oEmbed is iframe-only — treat as empty so page scrape runs.
      if (!image && isTikTokShellTitle(title) && !description) {
        return null
      }

      return {
        title: isTikTokShellTitle(title) ? description : title,
        description,
        image,
        author_name,
        html,
        canonical_url: url,
      }
    } catch (error) {
      console.debug('TikTok oEmbed error:', error)
      return null
    }
  }

  return null
}

/**
 * Resolve short links to a video id, try oEmbed, then scrape the video page.
 * Page scrape covers the common case where TikTok rate-limits oEmbed.
 */
export async function fetchTikTokMetadata(url: string): Promise<TikTokOEmbedResult | null> {
  const normalized = await normalizeTikTokUrlForOEmbed(url)
  const primary = await fetchTikTokOEmbed(normalized)
  if (primary && (primary.image || primary.title || primary.description)) {
    return primary
  }

  const pageUrl = extractTikTokVideoId(normalized)
    ? normalized
    : extractTikTokVideoId(url)
      ? buildTikTokOEmbedSourceUrl(extractTikTokVideoId(url)!)
      : null

  if (pageUrl) {
    const fromPage = await fetchTikTokPageMetadata(pageUrl)
    if (fromPage && (fromPage.image || fromPage.title || fromPage.description)) {
      return fromPage
    }
  }

  return primary
}
