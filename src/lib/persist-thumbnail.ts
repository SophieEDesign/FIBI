import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isUrlSafeForFetch, safeFetchWithRedirects } from '@/lib/ssrf'
import { isHostedThumbnailUrl } from '@/lib/persist-thumbnail-client'
import { isBrandAssetBytes, isBrandAssetUrl } from '@/lib/brand-assets'

export { isHostedThumbnailUrl }

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'])

function extFromContentType(contentType: string): string {
  const type = contentType.split(';')[0].trim().toLowerCase()
  if (type === 'image/png') return 'png'
  if (type === 'image/webp') return 'webp'
  if (type === 'image/gif') return 'gif'
  return 'jpg'
}

function refererForHost(hostname: string): string {
  if (hostname.includes('cdninstagram.com') || hostname.includes('instagram.com')) {
    return 'https://www.instagram.com/'
  }
  if (hostname.includes('fbcdn.net') || hostname.includes('facebook.com')) {
    return 'https://www.facebook.com/'
  }
  if (hostname.includes('tiktokcdn') || hostname.includes('tiktok.com')) {
    return 'https://www.tiktok.com/'
  }
  try {
    return `https://${hostname}/`
  } catch {
    return 'https://www.google.com/'
  }
}

/**
 * Download a remote preview image (SSRF-safe) for rehosting.
 * Returns null when the CDN blocks us or the response is not a usable image.
 */
export async function fetchRemoteImageBytes(
  imageUrl: string
): Promise<{ bytes: ArrayBuffer; contentType: string } | null> {
  if (!imageUrl || !isUrlSafeForFetch(imageUrl)) return null

  let parsed: URL
  try {
    parsed = new URL(imageUrl)
  } catch {
    return null
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) return null

  const hostname = parsed.hostname.toLowerCase()
  const referer = refererForHost(hostname)

  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 12000)
    const { response } = await safeFetchWithRedirects(imageUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: referer,
        Origin: referer.replace(/\/$/, ''),
        'Sec-Fetch-Dest': 'image',
        'Sec-Fetch-Mode': 'cors',
      },
    })
    clearTimeout(timeoutId)

    if (!response.ok) {
      console.debug(`persist-thumbnail: fetch ${response.status} for ${hostname}`)
      return null
    }

    const contentType = (response.headers.get('content-type') || 'image/jpeg')
      .split(';')[0]
      .trim()
      .toLowerCase()

    if (!contentType.startsWith('image/') || contentType.includes('svg')) {
      return null
    }

    // Normalize jpg alias
    const normalizedType =
      contentType === 'image/jpg' ? 'image/jpeg' : contentType
    if (!ALLOWED_TYPES.has(normalizedType) && normalizedType !== 'image/jpeg') {
      // Allow unknown image/* if reasonably small (some CDNs send octet-stream)
      if (normalizedType !== 'application/octet-stream' && !normalizedType.startsWith('image/')) {
        return null
      }
    }

    const bytes = await response.arrayBuffer()
    if (!bytes.byteLength || bytes.byteLength > MAX_BYTES) return null

    return {
      bytes,
      contentType:
        normalizedType === 'application/octet-stream' ? 'image/jpeg' : normalizedType,
    }
  } catch (error) {
    console.debug('persist-thumbnail: fetch failed', error)
    return null
  }
}

export type PersistThumbnailResult = {
  publicUrl: string
  path: string
} | null

/**
 * Rehost a remote thumbnail into the screenshots bucket and return the public URL.
 * Path: {userId}/thumbs/{itemId}.{ext}
 */
export async function persistRemoteThumbnail(
  supabase: SupabaseClient,
  opts: {
    userId: string
    itemId: string
    imageUrl: string
  }
): Promise<PersistThumbnailResult> {
  const { userId, itemId, imageUrl } = opts
  if (!userId || !itemId || !imageUrl) return null
  if (isBrandAssetUrl(imageUrl)) return null
  if (isHostedThumbnailUrl(imageUrl)) {
    return { publicUrl: imageUrl, path: '' }
  }

  const fetched = await fetchRemoteImageBytes(imageUrl)
  if (!fetched || (await isBrandAssetBytes(fetched.bytes))) return null

  const ext = extFromContentType(fetched.contentType)
  const filePath = `${userId}/thumbs/${itemId}.${ext}`

  const { error } = await supabase.storage.from('screenshots').upload(filePath, fetched.bytes, {
    contentType: fetched.contentType,
    cacheControl: '31536000',
    upsert: true,
  })

  if (error) {
    console.warn('persist-thumbnail: upload failed', error.message)
    return null
  }

  const { data: urlData } = supabase.storage.from('screenshots').getPublicUrl(filePath)
  if (!urlData?.publicUrl) return null

  return { publicUrl: urlData.publicUrl, path: filePath }
}

/**
 * Persist thumbnail for a saved item and update thumbnail_url when successful.
 * Non-throwing; returns the durable URL or null.
 */
export async function persistAndUpdateItemThumbnail(
  supabase: SupabaseClient,
  opts: {
    userId: string
    itemId: string
    imageUrl: string
  }
): Promise<string | null> {
  const result = await persistRemoteThumbnail(supabase, opts)
  if (!result?.publicUrl) return null
  if (isHostedThumbnailUrl(opts.imageUrl) && result.publicUrl === opts.imageUrl) {
    return result.publicUrl
  }

  const { error } = await supabase
    .from('saved_items')
    .update({ thumbnail_url: result.publicUrl })
    .eq('id', opts.itemId)
    .eq('user_id', opts.userId)

  if (error) {
    console.warn('persist-thumbnail: db update failed', error.message)
    return null
  }

  return result.publicUrl
}
