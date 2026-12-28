import { randomBytes } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'

export type ShareLinkType = 'copy' | 'collaborate'

function newShareToken(): string {
  return randomBytes(32).toString('hex')
}

/**
 * Get or create the active share link for a trip the caller owns.
 * Widening access issues a new token, so people holding an earlier link
 * do not gain the new permissions.
 */
export async function ensureShareLink(
  supabase: SupabaseClient,
  itineraryId: string,
  shareType: ShareLinkType
): Promise<{ token: string } | null> {
  const { data: existing, error: lookupError } = await supabase
    .from('itinerary_shares')
    .select('id, share_token, share_type')
    .eq('itinerary_id', itineraryId)
    .is('revoked_at', null)
    .maybeSingle()

  if (lookupError) {
    console.error('Error loading share token:', lookupError)
    return null
  }

  if (existing) {
    if (existing.share_type === shareType) return { token: existing.share_token }
    const narrowing = existing.share_type === 'collaborate' && shareType === 'copy'
    const token = narrowing ? (existing.share_token as string) : newShareToken()
    const { data: updated, error: updateError } = await supabase
      .from('itinerary_shares')
      .update({ share_type: shareType, share_token: token })
      .eq('id', existing.id)
      .eq('share_token', existing.share_token)
      .is('revoked_at', null)
      .select('share_token')
      .maybeSingle()
    if (updateError || !updated) {
      console.error('Error updating share token:', updateError)
      return null
    }
    return { token: updated.share_token }
  }

  const token = newShareToken()
  const { error: insertError } = await supabase
    .from('itinerary_shares')
    .insert({ itinerary_id: itineraryId, share_token: token, share_type: shareType })
  if (insertError) {
    console.error('Error creating share token:', insertError)
    return null
  }
  return { token }
}
