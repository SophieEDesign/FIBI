import type { Metadata } from 'next'
import LandingPage from '@/components/LandingPage'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { listPublishedCatalogueItems } from '@/lib/experiences/repository'
import { createClient } from '@/lib/supabase/server'
import { listPublishedGuides } from '@/lib/travel-guides'
import type { CatalogueItem } from '@/lib/discover/types'

// Force dynamic rendering
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  alternates: { canonical: '/' },
}

async function loadGuides() {
  try {
    return await listPublishedGuides({ limit: 3 })
  } catch {
    // The page works without guides. A paused or unreachable database must not break the homepage.
    return []
  }
}

async function loadTeasers(): Promise<CatalogueItem[]> {
  try {
    const items = await listPublishedCatalogueItems()
    const featured = items.filter((i) => i.featured)
    const rest = items.filter((i) => !i.featured)
    return [...featured, ...rest].slice(0, 6)
  } catch {
    return []
  }
}

/**
 * Public Home Page (root "/" – not wrapped by protected layout)
 *
 * Always shows the marketing LandingPage so inspiration/discovery stays the front door.
 * Signed-in people can open /app from the landing CTA — we no longer bounce them away.
 */
export default async function HomePage() {
  let signedIn = false

  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    signedIn = Boolean(user && !authError && !isAnonymousUser(user))
  } catch (error) {
    console.error('Home page auth check error:', error)
  }

  try {
    const [guides, teasers] = await Promise.all([loadGuides(), loadTeasers()])
    return <LandingPage guides={guides} teasers={teasers} signedIn={signedIn} />
  } catch (error) {
    console.error('Home page error:', error)
    return <LandingPage signedIn={signedIn} />
  }
}
