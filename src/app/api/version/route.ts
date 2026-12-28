import { NextResponse } from 'next/server'
import { readFileSync } from 'fs'
import { join } from 'path'

export const dynamic = 'force-dynamic'

/**
 * Version API Endpoint
 *
 * Returns the current app version from package.json and the build being served.
 * Used by the service worker and client to check for updates.
 */
export async function GET() {
  const build = process.env.NEXT_PUBLIC_APP_BUILD || ''
  try {
    const packagePath = join(process.cwd(), 'package.json')
    const packageContent = readFileSync(packagePath, 'utf-8')
    const packageJson = JSON.parse(packageContent)

    return NextResponse.json(
      { version: packageJson.version || '0.1.0', build },
      {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      }
    )
  } catch (error) {
    console.error('Error reading version:', error)
    // Fallback version
    return NextResponse.json(
      { version: '0.1.0', build },
      {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      }
    )
  }
}
