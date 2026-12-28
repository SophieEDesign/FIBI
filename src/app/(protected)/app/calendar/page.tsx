import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import CalendarView from '@/components/CalendarView'
import type { Itinerary, SavedItem } from '@/types/database'
import { findBrandTripCovers } from '@/lib/brand-assets'

export const dynamic = 'force-dynamic'

export default async function CalendarPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?redirect=/app/calendar')
  }

  const [{ data: itineraries }, { data: items }] = await Promise.all([
    supabase.from('itineraries').select('*').order('created_at', { ascending: false }),
    supabase.from('saved_items').select('*').order('created_at', { ascending: false }),
  ])

  const brandCovers = await findBrandTripCovers(
    supabase,
    ((itineraries as Itinerary[]) || []).map((i) => i.cover_image_url)
  )

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-gray-500">
          Loading your plans…
        </div>
      }
    >
      <CalendarView
        user={user}
        initialBrandCovers={brandCovers}
        initialItineraries={(itineraries as Itinerary[]) || []}
        initialItems={(items as SavedItem[]) || []}
      />
    </Suspense>
  )
}
