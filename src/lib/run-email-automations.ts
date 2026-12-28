/**
 * Core logic for running email automations.
 * Used by both cron endpoint and admin manual trigger.
 * Keeps evaluation logic separate from sending logic.
 *
 * Sending rules (skip user if any apply):
 * 1. Throttle: user received ANY automation email in last 48h
 * 2. Already sent: user has EVER received this template (never send same template twice)
 * 3. Lifecycle cap: user has received >= 3 lifecycle emails (all time)
 * 4. Rate limit: 550ms delay between sends (Resend: max 2 req/sec)
 */

import { getAdminSupabase } from '@/lib/admin'
import { sendEmail } from '@/lib/resend'
import {
  type UserWithStats,
  type AutomationRow,
  type TemplateRow,
  type AutomationConditions,
  fetchUsersWithStats,
  getUsersForAutomation,
  getUsersForOneOff,
} from '@/lib/email-automations'
import { personalizeEmailContent } from '@/lib/email-personalize'
import { GETTING_STARTED_SLUG } from '@/lib/getting-started-email'
import { getEmailFooterAddress } from '@/lib/site-settings'
import { checkFooterAddress, MISSING_FOOTER_MESSAGE } from '@/lib/email-footer-address'

const MAX_SEND_PER_RUN = 200
const MAX_ONE_OFF_PER_RUN = 500
const THROTTLE_HOURS = 48
const MAX_LIFECYCLE_EMAILS_PER_USER = 3
const DELAY_BETWEEN_SENDS_MS = 550 // Resend: max 2 req/sec; 550ms = ~1.8/sec safe
const MS_PER_HOUR = 60 * 60 * 1000
const FROM_EMAIL = 'hello@fibi.world'

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function footerBlocksSending(result: RunResult): Promise<boolean> {
  if (checkFooterAddress(await getEmailFooterAddress()).ok) return false
  result.errors.push(MISSING_FOOTER_MESSAGE)
  return true
}

export type RunResult = {
  sent: number
  skipped: number
  failed: number
  errors: string[]
  limitReached: boolean
  /** One-off sends: people skipped because they got this template in the last 24 hours. */
  skippedRecent?: number
}

function verifyCronKey(request: Request): boolean {
  const key = process.env.CRON_KEY?.trim() || ''
  const secret = process.env.CRON_SECRET?.trim() || ''
  const candidates = [key, secret].filter((token) => token.length >= 16)
  if (candidates.length === 0) return false
  const auth = request.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) return false
  const provided = auth.slice(7).trim()
  return candidates.includes(provided)
}

export function isCronAuthorized(request: Request): boolean {
  return verifyCronKey(request)
}

/**
 * Fetch users who received any automation email in the last 48 hours.
 */
async function getThrottledUserIds(
  adminClient: ReturnType<typeof getAdminSupabase>
): Promise<Set<string>> {
  const cutoff = new Date(Date.now() - THROTTLE_HOURS * MS_PER_HOUR).toISOString()
  const { data, error } = await adminClient
    .from('email_logs')
    .select('user_id')
    .not('user_id', 'is', null)
    .neq('template_slug', GETTING_STARTED_SLUG)
    .gte('sent_at', cutoff)

  if (error) {
    console.error('Error fetching email_logs for throttle:', error)
    return new Set()
  }

  return new Set((data ?? []).map((r: { user_id: string }) => r.user_id))
}

/**
 * Fetch user IDs who have already received >= MAX_LIFECYCLE_EMAILS_PER_USER automation emails (all time).
 * Never stack emails; early-stage products burn trust with over-emailing.
 */
async function getUsersAtLifecycleLimit(
  adminClient: ReturnType<typeof getAdminSupabase>
): Promise<Set<string>> {
  const { data, error } = await adminClient
    .from('email_logs')
    .select('user_id')
    .not('user_id', 'is', null)
    .neq('template_slug', GETTING_STARTED_SLUG)
    .eq('status', 'sent')

  if (error) {
    console.error('Error fetching email_logs for lifecycle limit:', error)
    return new Set()
  }

  const countByUser = new Map<string, number>()
  for (const row of data ?? []) {
    const uid = (row as { user_id: string }).user_id
    countByUser.set(uid, (countByUser.get(uid) ?? 0) + 1)
  }

  const atLimit = new Set<string>()
  for (const [uid, count] of countByUser) {
    if (count >= MAX_LIFECYCLE_EMAILS_PER_USER) atLimit.add(uid)
  }
  return atLimit
}

/**
 * Fetch users who have EVER received this template (all-time).
 * Never send the same template to the same user twice.
 */
async function getUsersWhoReceivedTemplate(
  adminClient: ReturnType<typeof getAdminSupabase>,
  templateSlug: string
): Promise<Set<string>> {
  const { data, error } = await adminClient
    .from('email_logs')
    .select('user_id')
    .eq('template_slug', templateSlug)
    .eq('status', 'sent')

  if (error) {
    console.error('Error fetching email_logs for template:', error)
    return new Set()
  }

  return new Set((data ?? []).map((r: { user_id: string }) => r.user_id))
}

/**
 * Run a single automation by ID. Used for "Run now" on automations page.
 * Respects same throttle, limit, and logging as runEmailAutomations.
 */
export async function runSingleAutomation(automationId: string): Promise<RunResult> {
  const result: RunResult = {
    sent: 0,
    skipped: 0,
    failed: 0,
    errors: [],
    limitReached: false,
  }

  if (await footerBlocksSending(result)) return result

  const adminClient = getAdminSupabase()

  const { data: automation, error: autoError } = await adminClient
    .from('email_automations')
    .select('*')
    .eq('id', automationId)
    .eq('is_active', true)
    .single()

  if (autoError || !automation) {
    result.errors.push('Automation not found or inactive')
    return result
  }

  const { data: template } = await adminClient
    .from('email_templates')
    .select('subject, html_content')
    .eq('slug', automation.template_slug)
    .single()

  if (!template) {
    result.errors.push(`Template not found: ${automation.template_slug}`)
    return result
  }

  const allUsers = await fetchUsersWithStats(adminClient)
  const candidates = await getUsersForAutomation(adminClient, automation as AutomationRow, allUsers)
  const throttledIds = await getThrottledUserIds(adminClient)
  const templateSentIds = await getUsersWhoReceivedTemplate(adminClient, automation.template_slug)
  const lifecycleLimitIds = await getUsersAtLifecycleLimit(adminClient)

  for (const user of candidates) {
    if (result.sent >= MAX_SEND_PER_RUN) {
      result.limitReached = true
      result.errors.push(`Stopped: max ${MAX_SEND_PER_RUN} emails per run reached`)
      break
    }
    if (throttledIds.has(user.id) || templateSentIds.has(user.id) || lifecycleLimitIds.has(user.id)) {
      result.skipped += 1
      continue
    }
    if (!user.email) {
      result.skipped += 1
      continue
    }
    try {
      const subject = personalizeEmailContent(template.subject, { fullName: user.full_name })
      const html = personalizeEmailContent(template.html_content, { fullName: user.full_name })
      const resendData = await sendEmail({
        to: user.email,
        subject,
        html,
        from: FROM_EMAIL,
        userId: user.id,
        plainTextFromHtml: true,
      })
      await adminClient.from('email_logs').insert({
        user_id: user.id,
        recipient_email: user.email,
        template_slug: automation.template_slug,
        automation_id: automation.id,
        status: 'sent',
        resend_email_id: resendData?.id ?? null,
      })
      if (automation.template_slug === 'founding-followup') {
        await adminClient.from('profiles').update({ founding_followup_sent: true }).eq('id', user.id)
      }
      throttledIds.add(user.id)
      templateSentIds.add(user.id)
      result.sent += 1
      await delay(DELAY_BETWEEN_SENDS_MS)
    } catch (err) {
      result.failed += 1
      result.errors.push(`User ${user.email}: ${err instanceof Error ? err.message : String(err)}`)
      try {
        await adminClient.from('email_logs').insert({
          user_id: user.id,
          recipient_email: user.email,
          template_slug: automation.template_slug,
          automation_id: automation.id,
          status: 'failed',
          error_detail: err instanceof Error ? err.message : String(err),
        })
      } catch {
        /* ignore */
      }
      await delay(DELAY_BETWEEN_SENDS_MS)
    }
  }

  return result
}

/**
 * Run a one-off send: send a template to all users matching filters (e.g. confirmed only).
 * Always restricts to marketing_opt_in. Skips anyone who got this template in the last 24 hours.
 */
export async function runOneOffSend(
  templateSlug: string,
  filters: AutomationConditions | null | undefined,
  options: { delayMs?: number } = {}
): Promise<RunResult> {
  const delayMs = options.delayMs ?? DELAY_BETWEEN_SENDS_MS
  const result: RunResult = {
    sent: 0,
    skipped: 0,
    failed: 0,
    errors: [],
    limitReached: false,
  }

  if (await footerBlocksSending(result)) return result

  const adminClient = getAdminSupabase()

  const { data: template, error: templateError } = await adminClient
    .from('email_templates')
    .select('subject, html_content')
    .eq('slug', templateSlug)
    .single()

  if (templateError || !template) {
    result.errors.push(templateError ? `Template error: ${templateError.message}` : `Template not found: ${templateSlug}`)
    return result
  }

  let users: UserWithStats[]
  try {
    users = await getUsersForOneOff(adminClient, filters ?? null)
  } catch (err) {
    result.errors.push(err instanceof Error ? err.message : 'Failed to fetch recipients')
    return result
  }

  const recentIds = new Set<string>()
  const recentEmails = new Set<string>()
  const since = new Date(Date.now() - 24 * MS_PER_HOUR).toISOString()
  for (let from = 0; ; from += 1000) {
    const { data, error } = await adminClient
      .from('email_logs')
      .select('id, user_id, recipient_email')
      .eq('template_slug', templateSlug)
      .eq('status', 'sent')
      .gte('sent_at', since)
      .order('id', { ascending: true })
      .range(from, from + 999)
    if (error) {
      result.errors.push(`Could not check recent sends: ${error.message}`)
      return result
    }
    for (const row of (data ?? []) as { user_id: string | null; recipient_email: string | null }[]) {
      if (row.user_id) recentIds.add(row.user_id)
      if (row.recipient_email) recentEmails.add(row.recipient_email.trim().toLowerCase())
    }
    if ((data?.length ?? 0) < 1000) break
  }
  result.skippedRecent = 0

  for (const user of users) {
    if (user.email && (recentIds.has(user.id) || recentEmails.has(user.email.trim().toLowerCase()))) {
      result.skipped += 1
      result.skippedRecent += 1
      continue
    }
    if (result.sent >= MAX_ONE_OFF_PER_RUN) {
      result.limitReached = true
      result.errors.push(`Stopped: max ${MAX_ONE_OFF_PER_RUN} one-off emails per run`)
      break
    }
    if (!user.email) {
      result.skipped += 1
      continue
    }
    try {
      const subject = personalizeEmailContent(template.subject, { fullName: user.full_name })
      const html = personalizeEmailContent(template.html_content, { fullName: user.full_name })
      const resendData = await sendEmail({
        to: user.email,
        subject,
        html,
        from: FROM_EMAIL,
        userId: user.id,
        plainTextFromHtml: true,
      })
      await adminClient.from('email_logs').insert({
        user_id: user.id,
        recipient_email: user.email,
        template_slug: templateSlug,
        automation_id: null,
        status: 'sent',
        resend_email_id: resendData?.id ?? null,
      })
      result.sent += 1
      await delay(delayMs)
    } catch (err) {
      result.failed += 1
      result.errors.push(`User ${user.email}: ${err instanceof Error ? err.message : String(err)}`)
      try {
        await adminClient.from('email_logs').insert({
          user_id: user.id,
          recipient_email: user.email,
          template_slug: templateSlug,
          automation_id: null,
          status: 'failed',
          error_detail: err instanceof Error ? err.message : String(err),
        })
      } catch {
        /* ignore */
      }
      await delay(delayMs)
    }
  }

  return result
}

/**
 * Run all active email automations (excluding manual).
 */
export async function runEmailAutomations(): Promise<RunResult> {
  const result: RunResult = {
    sent: 0,
    skipped: 0,
    failed: 0,
    errors: [],
    limitReached: false,
  }

  const adminClient = getAdminSupabase()

  const { data: automations, error: autoError } = await adminClient
    .from('email_automations')
    .select('*')
    .eq('is_active', true)
    .neq('trigger_type', 'manual')

  if (autoError) {
    result.errors.push(`Failed to fetch automations: ${autoError.message}`)
    console.error('email-automations: fetch automations error', autoError)
    return result
  }

  if (!automations?.length) {
    return result
  }

  if (await footerBlocksSending(result)) return result

  const { data: templates, error: templateError } = await adminClient
    .from('email_templates')
    .select('id, slug, subject, html_content')

  if (templateError || !templates?.length) {
    result.errors.push(templateError ? `Failed to fetch templates: ${templateError.message}` : 'No templates found')
    return result
  }

  const templateMap = new Map<string, TemplateRow>()
  templates.forEach((t: TemplateRow) => templateMap.set(t.slug, t))

  let allUsers: UserWithStats[] | null = null

  for (const automation of automations as AutomationRow[]) {
    const template = templateMap.get(automation.template_slug)
    if (!template) {
      result.errors.push(`Template not found: ${automation.template_slug}`)
      continue
    }

    if (result.sent >= MAX_SEND_PER_RUN) {
      result.limitReached = true
      result.errors.push(`Stopped: max ${MAX_SEND_PER_RUN} emails per run reached`)
      break
    }

    if (!allUsers) {
      try {
        allUsers = await fetchUsersWithStats(adminClient)
      } catch (err) {
        result.errors.push(`Failed to fetch users: ${err instanceof Error ? err.message : 'Unknown error'}`)
        break
      }
    }

    const candidates = await getUsersForAutomation(adminClient, automation, allUsers)
    const throttledIds = await getThrottledUserIds(adminClient)
    const templateSentIds = await getUsersWhoReceivedTemplate(adminClient, automation.template_slug)
    const lifecycleLimitIds = await getUsersAtLifecycleLimit(adminClient)

    for (const user of candidates) {
      if (result.sent >= MAX_SEND_PER_RUN) {
        result.limitReached = true
        result.errors.push(`Stopped: max ${MAX_SEND_PER_RUN} emails per run reached`)
        break
      }

      if (throttledIds.has(user.id) || templateSentIds.has(user.id) || lifecycleLimitIds.has(user.id)) {
        result.skipped += 1
        continue
      }

      if (!user.email) {
        result.skipped += 1
        continue
      }

      try {
        const subject = personalizeEmailContent(template.subject, { fullName: user.full_name })
        const html = personalizeEmailContent(template.html_content, { fullName: user.full_name })
        const resendData = await sendEmail({
          to: user.email,
          subject,
          html,
          from: FROM_EMAIL,
          userId: user.id,
          plainTextFromHtml: true,
        })
        await adminClient.from('email_logs').insert({
          user_id: user.id,
          recipient_email: user.email,
          template_slug: automation.template_slug,
          automation_id: automation.id,
          status: 'sent',
          resend_email_id: resendData?.id ?? null,
        })
        if (automation.template_slug === 'founding-followup') {
          await adminClient.from('profiles').update({ founding_followup_sent: true }).eq('id', user.id)
        }
        throttledIds.add(user.id)
        templateSentIds.add(user.id)
        result.sent += 1
        await delay(DELAY_BETWEEN_SENDS_MS)
      } catch (err) {
        result.failed += 1
        const msg = err instanceof Error ? err.message : String(err)
        result.errors.push(`User ${user.email}: ${msg}`)

        try {
          await adminClient.from('email_logs').insert({
            user_id: user.id,
            recipient_email: user.email,
            template_slug: automation.template_slug,
            automation_id: automation.id,
            status: 'failed',
            error_detail: msg,
          })
        } catch (logErr) {
          console.error('Failed to log failed send:', logErr)
        }
        await delay(DELAY_BETWEEN_SENDS_MS)
      }
    }
  }

  return result
}
