import { NextResponse } from 'next/server'
import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * Public manifest endpoint – no auth. Used by <link rel="manifest" href="/api/manifest" />.
 *
 * If you see 401 on this URL (e.g. on Vercel previews):
 * - Vercel Deployment Protection (password/auth) applies to the whole deployment.
 * - To fix: Project → Settings → Deployment Protection → add the preview domain to
 *   "Deployment Protection Exceptions" (unprotect that domain), or disable protection
 *   for previews, so the manifest returns 200 and PWA install works.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const HEADERS = {
  'Content-Type': 'application/manifest+json',
  'Cache-Control': 'public, max-age=3600, must-revalidate',
  'Access-Control-Allow-Origin': '*',
}

export async function GET() {
  try {
    const path = join(process.cwd(), 'public', 'manifest.json')
    const raw = readFileSync(path, 'utf-8')
    const manifest = JSON.parse(raw)
    return NextResponse.json(manifest, { status: 200, headers: HEADERS })
  } catch {
    return NextResponse.json(
      {
        name: 'FIBI',
        short_name: 'FIBI',
        description: 'Less scrolling. More living. Save the things you want to do.',
        start_url: '/?source=pwa',
        scope: '/',
        display: 'standalone',
        background_color: '#0A0A1C',
        theme_color: '#0A0A1C',
        orientation: 'portrait',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
        ],
      },
      { status: 200, headers: HEADERS }
    )
  }
}
