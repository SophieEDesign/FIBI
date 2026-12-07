import LandingPage from '@/components/LandingPage'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { createClient } from '@/lib/supabase/server'
import { listPublishedGuides } from '@/lib/travel-guides'
import { redirect } from 'next/navigation'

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
 * Shows LandingPage for signed-out and anonymous visitors.
 * Only full accounts redirect to /app — anonymous sessions must still reach the landing page.
 */
export default async function HomePage() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (user && !authError && !isAnonymousUser(user)) {
      redirect('/app')
    }

    return <LandingPage guides={await loadGuides()} />
  } catch (error) {
    // redirect() throws a control-flow error that must pass through untouched.
    if (error && typeof error === 'object' && 'digest' in error && String((error as { digest?: unknown }).digest).startsWith('NEXT_REDIRECT')) {
      throw error
    }
    console.error('Home page error:', error)
    return <LandingPage />
  }
}
