import type { SupabaseClient } from '@supabase/supabase-js'
import { itineraryDatePatch, type EventDateFields } from '@/lib/trip-event-dates'

/** Keep a plan's dates in step with dated events already on it. */
export async function syncPlanDatesFromEvents(
  supabase: SupabaseClient,
  itineraryId: string
): Promise<{ start_date: string; end_date: string } | null> {
  const [{ data: trip, error: tripError }, { data: places, error: placesError }] = await Promise.all([
    supabase.from('itineraries').select('start_date, end_date').eq('id', itineraryId).maybeSingle(),
    supabase.from('saved_items').select('event_start_date, event_end_date').eq('itinerary_id', itineraryId),
  ])
  if (tripError || placesError || !trip) return null

  const patch = itineraryDatePatch(trip, (places ?? []) as EventDateFields[])
  if (!patch) return null

  const { error } = await supabase.from('itineraries').update(patch).eq('id', itineraryId)
  if (error) {
    console.error('Error updating plan dates from events:', error)
    return null
  }
  return patch
}
