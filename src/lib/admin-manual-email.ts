import type { SupabaseClient } from '@supabase/supabase-js'
import { isEmailOptedOut } from '@/lib/marketing-unsubscribe'
import { sendEmail } from '@/lib/resend'
import { getEmailFooterAddress } from '@/lib/site-settings'
import { checkFooterAddress, MISSING_FOOTER_MESSAGE } from '@/lib/email-footer-address'

export class MissingFooterError extends Error {
  constructor() {
    super(MISSING_FOOTER_MESSAGE)
    this.name = 'MissingFooterError'
  }
}

export const NOT_OPTED_IN_MESSAGE = "This person hasn't opted in to product emails"

/** True when this account opted in to marketing email and is not suppressed. */
export async function canReceiveMarketing(
  admin: SupabaseClient,
  userId: string,
  email: string
): Promise<boolean> {
  const { data, error } = await admin
    .from('profiles')
    .select('marketing_opt_in')
    .eq('id', userId)
    .maybeSingle()
  if (error || data?.marketing_opt_in !== true) return false
  return !(await isEmailOptedOut(email))
}

/** Send a manual marketing email to one account and record it in email_logs. */
export async function sendManualMarketingEmail(
  admin: SupabaseClient,
  {
    userId,
    email,
    templateSlug,
    subject,
    html,
  }: { userId: string; email: string; templateSlug: string; subject: string; html: string }
): Promise<void> {
  if (!checkFooterAddress(await getEmailFooterAddress()).ok) throw new MissingFooterError()
  const log = {
    user_id: userId,
    recipient_email: email,
    template_slug: templateSlug,
    automation_id: null,
  }
  let resendData: { id?: string } | undefined
  try {
    resendData = await sendEmail({ to: email, subject, html, userId, plainTextFromHtml: true })
  } catch (err) {
    await admin.from('email_logs').insert({
      ...log,
      status: 'failed',
      error_detail: err instanceof Error ? err.message : String(err),
    })
    throw err
  }
  const { error } = await admin.from('email_logs').insert({
    ...log,
    status: 'sent',
    resend_email_id: resendData?.id ?? null,
  })
  if (error) console.error('[manual-email] Could not write email_logs:', error)
}

/** Find the account that owns an email address, if there is one. */
export async function findAccountIdByEmail(
  admin: SupabaseClient,
  email: string
): Promise<string | undefined> {
  const wanted = email.trim().toLowerCase()
  if (!wanted) return undefined
  try {
    const { data, error } = await admin.rpc('list_admin_people', {
      p_q: wanted,
      p_state: null,
      p_limit: 200,
      p_offset: 0,
    })
    if (!error && Array.isArray(data)) {
      return (data as { id: string; email: string | null }[]).find(
        (row) => row.email?.trim().toLowerCase() === wanted
      )?.id
    }
    for (let page = 1; ; page += 1) {
      const { data: list, error: listError } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
      if (listError) return undefined
      const users = list.users ?? []
      const match = users.find((u) => u.email?.trim().toLowerCase() === wanted)
      if (match) return match.id
      if (users.length < 1000) return undefined
    }
  } catch {
    return undefined
  }
}
