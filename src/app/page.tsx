import LandingPage from '@/components/LandingPage'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { createClient } from '@/lib/supabase/server'
import { listPublishedGuides } from '@/lib/travel-guides'

// Force dynamic rendering
export const dynamic = 'force-dynamic'

async function loadGuides() {
  try {
    return await listPublishedGuides({ limit: 3 })
  } catch {
    // The page works without guides. A paused or unreachable database must not break the homepage.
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
    return <LandingPage guides={await loadGuides()} signedIn={signedIn} />
  } catch (error) {
    console.error('Home page error:', error)
    return <LandingPage signedIn={signedIn} />
  }
}
