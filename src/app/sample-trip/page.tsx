import type { Metadata } from 'next'
import SampleTripView from '@/components/SampleTripView'
import { getSamplePlace, SAMPLE_TRIP_NAME } from '@/lib/sample-trip'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: `${SAMPLE_TRIP_NAME}: a sample trip`,
  description:
    'Look around a sample trip. Open a place, see it on the map and flick through two days in Lisbon. No account needed.',
  alternates: { canonical: '/sample-trip' },
}

export default async function SampleTripPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string | string[] }>
}) {
  const { place } = await searchParams
  const placeId = Array.isArray(place) ? place[0] : place
  const initialPlaceId = getSamplePlace(placeId)?.id ?? null
  return <SampleTripView initialPlaceId={initialPlaceId} />
}
