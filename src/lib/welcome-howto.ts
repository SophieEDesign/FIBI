import type { SupabaseClient } from '@supabase/supabase-js'
import { isMissingSchema } from '@/lib/schema-errors'

/** Whether the first-visit welcome should open on its own. */
export async function shouldAutoOpenWelcome(supabase: SupabaseClient, userId: string): Promise<boolean> {
  try {
    const [saved, profile] = await Promise.all([
      supabase.from('saved_items').select('id', { count: 'exact', head: true }).eq('user_id', userId),
      supabase.from('profiles').select('welcome_howto_dismissed_at').eq('id', userId).maybeSingle(),
    ])
    if (saved.error || (saved.count ?? 0) > 0) return false
    if (profile.error) return isMissingSchema(profile.error)
    return !profile.data?.welcome_howto_dismissed_at
  } catch {
    return false
  }
}

export async function rememberWelcomeDismissed(supabase: SupabaseClient, userId: string): Promise<void> {
  try {
    await supabase
      .from('profiles')
      .update({ welcome_howto_dismissed_at: new Date().toISOString() })
      .eq('id', userId)
      .is('welcome_howto_dismissed_at', null)
  } catch {
    // The local flag still keeps it closed on this device.
  }
}
