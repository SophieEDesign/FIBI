import { NextRequest, NextResponse } from 'next/server'
import { hostnameAllowedBySuffix, safeFetchWithRedirects } from '@/lib/ssrf'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const ALLOWED_HOSTS = [
  'fbcdn.net',
  'cdninstagram.com',
  'instagram.com',
  'facebook.com',
  'tiktokcdn.com',
  'tiktokcdn-us.com',
  'tiktok.com',
] as const

const MAX_BYTES = 5 * 1024 * 1024 // 5 MB

function isAllowedImageHost(url: string): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase()
    return hostnameAllowedBySuffix(hostname, ALLOWED_HOSTS)
  } catch {
    return false
  }
}

function isImageContentType(contentType: string | null): boolean {
  if (!contentType) return false
  const base = contentType.split(';')[0]?.trim().toLowerCase() || ''
  return base.startsWith('image/')
}

/**
 * Image proxy for CDNs that block direct browser access (FB/IG/TikTok).
 * Only allowlisted hosts; hop re-checked; image Content-Type only; size capped.
 */
export async function GET(request: NextRequest) {
  try {
    const limited = rateLimit(`image-proxy:${clientIp(request)}`, {
      limit: 60,
      windowMs: 60_000,
    })
    if (!limited.ok) {
      return NextResponse.json(
        { error: 'Too many requests' },
        {
          status: 429,
          headers: { 'Retry-After': String(limited.retryAfterSec) },
        }
      )
    }

    const imageUrl = request.nextUrl.searchParams.get('url')

    if (!imageUrl || typeof imageUrl !== 'string') {
      return NextResponse.json({ error: 'URL parameter is required' }, { status: 400 })
    }

    let parsedUrl: URL
    try {
      parsedUrl = new URL(imageUrl)
    } catch {
      return NextResponse.json({ error: 'Invalid URL format' }, { status: 400 })
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      return NextResponse.json(
        { error: 'Only HTTP and HTTPS URLs are allowed' },
        { status: 400 }
      )
    }

    if (!isAllowedImageHost(imageUrl)) {
      // Do not open-redirect to arbitrary hosts
      return NextResponse.json({ error: 'URL not allowed' }, { status: 400 })
    }

    const hostname = parsedUrl.hostname.toLowerCase()

    try {
      let referer = `${parsedUrl.origin}/`
      if (hostnameAllowedBySuffix(hostname, ['cdninstagram.com', 'instagram.com'])) {
        referer = 'https://www.instagram.com/'
      } else if (hostnameAllowedBySuffix(hostname, ['fbcdn.net', 'facebook.com'])) {
        referer = 'https://www.facebook.com/'
      } else if (
        hostnameAllowedBySuffix(hostname, ['tiktokcdn.com', 'tiktokcdn-us.com', 'tiktok.com'])
      ) {
        referer = 'https://www.tiktok.com/'
      }

      const { response } = await safeFetchWithRedirects(imageUrl, {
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
        isHopAllowed: isAllowedImageHost,
      })

      if (!response.ok) {
        if (response.status === 403) {
          console.debug(`Image proxy 403 (CDN blocks server fetch): ${hostname}`)
        } else {
          console.warn(`Image proxy failed: ${response.status} for ${hostname}`)
        }
        return new NextResponse(null, { status: 404 })
      }

      const contentType = response.headers.get('content-type')
      if (!isImageContentType(contentType)) {
        try {
          await response.body?.cancel()
        } catch {
          // ignore
        }
        return new NextResponse(null, { status: 404 })
      }

      const contentLength = response.headers.get('content-length')
      if (contentLength && Number(contentLength) > MAX_BYTES) {
        try {
          await response.body?.cancel()
        } catch {
          // ignore
        }
        return new NextResponse(null, { status: 404 })
      }

      const reader = response.body?.getReader()
      if (!reader) {
        return new NextResponse(null, { status: 404 })
      }

      const chunks: Uint8Array[] = []
      let total = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (!value) continue
        total += value.byteLength
        if (total > MAX_BYTES) {
          try {
            await reader.cancel()
          } catch {
            // ignore
          }
          return new NextResponse(null, { status: 404 })
        }
        chunks.push(value)
      }

      const imageBuffer = new Uint8Array(total)
      let offset = 0
      for (const chunk of chunks) {
        imageBuffer.set(chunk, offset)
        offset += chunk.byteLength
      }

      return new NextResponse(imageBuffer, {
        status: 200,
        headers: {
          'Content-Type': contentType!.split(';')[0]!.trim(),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=3600, must-revalidate',
        },
      })
    } catch (error) {
      console.error('Image proxy error:', error)
      return new NextResponse(null, { status: 404 })
    }
  } catch (error: unknown) {
    console.error('Image proxy API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
