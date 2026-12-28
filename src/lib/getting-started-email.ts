import type { User } from '@supabase/supabase-js'
import { getAdminSupabase } from '@/lib/admin'
import {
  GETTING_STARTED_EMAIL_SUBJECT,
  getGettingStartedEmailHtml,
  getGettingStartedEmailText,
} from '@/lib/email-templates'
import { sendEmail } from '@/lib/resend'
import { getSiteBaseUrl } from '@/lib/unsubscribe-token'

export const GETTING_STARTED_SLUG = 'getting-started'

/** Server-only app_metadata marker for an anonymous upgrade waiting on email confirmation. */
const UPGRADE_MARKER = 'getting_started_upgrade'

const NEW_ACCOUNT_WINDOW_MS = 24 * 60 * 60 * 1000

function isNewAccount(createdAt: string | null | undefined, now = Date.now()): boolean {
  const created = createdAt ? Date.parse(createdAt) : NaN
  return Number.isFinite(created) && now - created <= NEW_ACCOUNT_WINDOW_MS
}

type AccountUser = Pick<User, 'id'> &
  Partial<Pick<User, 'email' | 'created_at' | 'is_anonymous' | 'app_metadata'>>

/**
 * Send the one-time getting-started service email.
 * Never throws. Returns true only when this call sent it.
 */
export async function sendGettingStartedEmail(user: AccountUser): Promise<boolean> {
  if (!user.email || user.is_anonymous) return false
  try {
    const admin = getAdminSupabase()
    const { data: profile, error } = await admin
      .from('profiles')
      .select('welcome_email_sent')
      .eq('id', user.id)
      .maybeSingle()
    if (error || !profile || profile.welcome_email_sent) return false

    const siteUrl = getSiteBaseUrl()
    const resendData = await sendEmail({
      to: user.email,
      subject: GETTING_STARTED_EMAIL_SUBJECT,
      html: getGettingStartedEmailHtml(siteUrl),
      text: getGettingStartedEmailText(siteUrl),
      from: 'FIBI <hello@fibi.world>',
      transactional: true,
      preheader: 'How to save your first place',
      footerReason: 'This message was sent because you created a FIBI account.',
      idempotencyKey: `${GETTING_STARTED_SLUG}/${user.id}`,
    })

    const { error: flagError } = await admin
      .from('profiles')
      .update({ welcome_email_sent: true })
      .eq('id', user.id)
    if (flagError) console.error('[getting-started] Could not set welcome_email_sent:', flagError)

    const { error: logError } = await admin.from('email_logs').insert({
      user_id: user.id,
      recipient_email: user.email,
      template_slug: GETTING_STARTED_SLUG,
      automation_id: null,
      status: 'sent',
      resend_email_id: resendData?.id ?? null,
    })
    if (logError) console.error('[getting-started] Could not write email_logs:', logError)
    return true
  } catch (err) {
    console.warn('[getting-started] Email not sent:', err instanceof Error ? err.message : String(err))
    return false
  }
}

/** A new Google or magic-link account signing in through the callback for the first time. */
export async function shouldOfferMarketingPrompt(user: AccountUser): Promise<boolean> {
  if (!isNewAccount(user.created_at) || isUpgradedAccount(user)) return false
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

export function isUpgradedAccount(user: AccountUser): boolean {
  return Boolean(user.app_metadata?.[UPGRADE_MARKER])
}

/** Google, magic-link and confirmed upgrades arriving through the auth callback. */
export async function sendGettingStartedAfterCallback(user: AccountUser): Promise<boolean> {
  const upgraded = isUpgradedAccount(user)
  if (!upgraded && !isNewAccount(user.created_at)) return false
  return sendGettingStartedEmail(user)
}

/**
 * Called before and after an anonymous session is upgraded.
 * While anonymous it leaves a marker; once the account has an email it sends.
 */
export async function handleAnonymousUpgrade(user: AccountUser): Promise<boolean> {
  try {
    const marked = Boolean(user.app_metadata?.[UPGRADE_MARKER])
    if (user.is_anonymous || !user.email) {
      if (marked || !user.is_anonymous) return false
      const { error } = await getAdminSupabase().auth.admin.updateUserById(user.id, {
        app_metadata: { [UPGRADE_MARKER]: new Date().toISOString() },
      })
      if (error) console.warn('[getting-started] Could not mark upgrade:', error.message)
      return false
    }

    // Older accounts without the marker can't trigger this.
    if (!marked && !isNewAccount(user.created_at)) return false
    return sendGettingStartedEmail(user)
  } catch (err) {
    console.warn('[getting-started] Upgrade handling failed:', err instanceof Error ? err.message : String(err))
    return false
  }
}
