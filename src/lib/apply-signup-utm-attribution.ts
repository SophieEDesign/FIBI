import type { SupabaseClient } from '@supabase/supabase-js'
import type { NextRequest } from 'next/server'
import { getAdminSupabase } from '@/lib/admin'
import { applySignupGuideAttribution } from '@/lib/apply-signup-guide-attribution'
import { GUIDE_ATTR_COOKIE } from '@/lib/guide-attribution'
import { parseUtmCookie, UTM_ATTR_COOKIE } from '@/lib/utm-attribution'

/**
 * Write first-touch UTM attribution once per profile.
 * Never throws, so sign-up still works if the columns are missing.
 */
export async function applySignupUtmAttribution(
  admin: SupabaseClient,
  userId: string,
  cookieValue: string | null | undefined
): Promise<boolean> {
  const utm = parseUtmCookie(cookieValue)
  if (!utm) return false

  try {
    const now = new Date().toISOString()
    const { data, error } = await admin
      .from('profiles')
      .update({
        signup_utm_source: utm.source,
        signup_utm_medium: utm.medium,
        signup_utm_campaign: utm.campaign,
        signup_utm_at: now,
        updated_at: now,
      })
      .eq('id', userId)
      .is('signup_utm_at', null)
      .select('id')
    if (error) {
      console.warn('Could not set UTM attribution:', error.message)
      return false
    }
    return (data?.length ?? 0) > 0
  } catch (err) {
    console.warn('Could not set UTM attribution:', err instanceof Error ? err.message : String(err))
    return false
  }
}

const NEW_ACCOUNT_WINDOW_MS = 24 * 60 * 60 * 1000

/** True when an account returning through the auth callback looks newly created. */
export function isNewCallbackAccount(createdAt: string | null | undefined, now = Date.now()): boolean {
  const created = createdAt ? Date.parse(createdAt) : NaN
  return Number.isFinite(created) && now - created <= NEW_ACCOUNT_WINDOW_MS
}

/** A new Google or magic-link account that has not signed in through the callback before. */
export async function isFirstCallbackSignIn(user: { id: string; created_at?: string }): Promise<boolean> {
  if (!isNewCallbackAccount(user.created_at)) return false
  try {
    const { data, error } = await getAdminSupabase()
      .from('profiles')
      .select('email_verified_at')
      .eq('id', user.id)
      .maybeSingle()
    return !error && Boolean(data) && !data?.email_verified_at
  } catch {
    return false
  }
}

export async function applyCallbackAttribution(request: NextRequest, userId: string): Promise<void> {
  const guideCookie = request.cookies.get(GUIDE_ATTR_COOKIE)?.value
  const utmCookie = request.cookies.get(UTM_ATTR_COOKIE)?.value
  if (!guideCookie && !utmCookie) return
  try {
    const admin = getAdminSupabase()
    await applySignupUtmAttribution(admin, userId, utmCookie)
    await applySignupGuideAttribution(admin, userId, guideCookie)
  } catch (err) {
    console.warn('Auth callback attribution failed:', err instanceof Error ? err.message : String(err))
  }
}
