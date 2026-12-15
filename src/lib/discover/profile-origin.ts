import { isAnonymousUser } from '@/lib/anonymous-auth'
import { createClient } from '@/lib/supabase/server'
import { rowToTravelProfile, type TravelProfile } from '@/lib/travel-profile'

/**
 * Home from the signed-in person's travel profile.
 * Used when Discover has no typed starting point, so miles can still be worked out.
 * Guests and anonymous sessions are skipped.
 */
export async function loadTravelProfileForDiscover(): Promise<TravelProfile | null> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user || isAnonymousUser(user)) return null

    const { data, error } = await supabase
      .from('travel_profiles')
      .select('*')
      .eq('user_id', user.id)
      .eq('is_default', true)
      .maybeSingle()

    if (error || !data) return null
    return rowToTravelProfile(data as Record<string, unknown>)
  } catch {
    return null
  }
}

/** Plain label for the profile home. Prefer postcode, then town, then the profile name. */
export function travelProfileOriginLabel(profile: TravelProfile): string | null {
  return profile.originPostcode || profile.originTown || (profile.label ? profile.label : null)
}
