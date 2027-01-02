'use client'

import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import { useAuth } from '@/lib/useAuth'
import HomeGrid from '@/components/HomeGrid'
import ServiceWorkerRegistration from '@/components/ServiceWorkerRegistration'
import PushPermissionPrompt from '@/components/PushPermissionPrompt'
import SharingTutorial from '@/components/SharingTutorial'

/**
 * Inner component that uses useSearchParams
 * Must be wrapped in Suspense to avoid build errors
 */
function AppHomeContent() {
  const { user, loading } = useAuth()
  const searchParams = useSearchParams()

  // Auth redirect is handled by (protected) layout; no redirect here to avoid loop
  // Auth codes must be exchanged on /auth/callback (not forwarded from /app)

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-500">
        Loading your places…
      </div>
    )
  }

  if (!user) {
    return null // Layout handles redirect; defensive guard
  }

  const confirmed = searchParams.get('confirmed') === 'true'

  return (
    <>
      <HomeGrid user={user} confirmed={confirmed} />
      <ServiceWorkerRegistration />
      <PushPermissionPrompt />
      <SharingTutorial userId={user.id} />
    </>
  )
}

/**
 * App Home Page (Authenticated)
 * 
 * Shows HomeGrid for authenticated users.
 * Redirects to login if not authenticated.
 * 
 * WHY ServiceWorkerRegistration is here:
 * - Home page is a safe, stable page (no immediate redirects)
 * - Registers SW after page loads, avoiding auth redirect race conditions
 * - NOT in RootLayout to prevent SW registration on every request
 */
export default function AppHomePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center text-gray-500">
        Loading your places…
      </div>
    }>
      <AppHomeContent />
    </Suspense>
  )
}
