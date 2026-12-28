/**
 * Campaign send runner: resolve segment/filters → rate-limited Resend loop → update campaign stats.
 */

import { createHash } from 'crypto'
import { getAdminSupabase } from '@/lib/admin'
import { sendEmail } from '@/lib/resend'
import type { AutomationConditions } from '@/lib/email-automations'
import { resolveCampaignRecipients, type CampaignRecipient } from '@/lib/campaign-audience'
import { audienceFromFilters } from '@/lib/campaign-options'
import { addUtmToEmailHtml } from '@/lib/email-utm'
import { buildMailingListUnsubscribeApiUrl, buildMailingListUnsubscribeUrl } from '@/lib/mailing-list'
import { getEmailFooterAddress } from '@/lib/site-settings'
import { checkFooterAddress, MISSING_FOOTER_MESSAGE } from '@/lib/email-footer-address'
import { createUnsubscribeToken } from '@/lib/unsubscribe-token'
import { personalizeEmailContent } from '@/lib/email-personalize'
import { isCronAuthorized, type RunResult } from '@/lib/run-email-automations'

const MAX_CAMPAIGN_PER_RUN = 500
/** Stop well before the 300 second function limit. */
const RUN_BUDGET_MS = 240 * 1000
const STUCK_AFTER_MS = 15 * 60 * 1000
const CLAIMABLE_STATUSES = ['draft', 'scheduled', 'failed']

export { MISSING_FOOTER_MESSAGE }
const DELAY_BETWEEN_SENDS_MS = 550
const FROM_EMAIL = 'hello@fibi.world'

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export { isCronAuthorized }

export type CampaignRow = {
  id: string
  name: string
  template_slug: string
  segment_id: string | null
  filters: AutomationConditions | null
  status: string
  scheduled_at: string | null
  audience_count: number
  sent_count: number
  failed_count: number
  subject?: string | null
  preview_text?: string | null
  from_name?: string | null
  from_email?: string | null
  reply_to?: string | null
  html_content?: string | null
}

function buildFromAddress(fromName: string | null | undefined, fromEmail: string | null | undefined): string {
  const email = (fromEmail?.trim() || FROM_EMAIL).replace(/[<>]/g, '')
  const name = fromName?.trim()
  if (name) return `${name.replace(/[<>]/g, '')} <${email}>`
  return email
}

function withPreheader(html: string, previewText: string | null | undefined): string {
  const text = previewText?.trim()
  if (!text) return html
  const safe = text.replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const preheader = `<div style="display:none;font-size:1px;color:#ffffff;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${safe}</div>`
  return `${preheader}${html}`
}

async function resolveCampaignFilters(
  admin: ReturnType<typeof getAdminSupabase>,
  campaign: CampaignRow
): Promise<AutomationConditions | null> {
  if (campaign.segment_id) {
    const { data: seg } = await admin
      .from('email_segments')
      .select('conditions')
      .eq('id', campaign.segment_id)
      .maybeSingle()
    if (seg?.conditions && typeof seg.conditions === 'object') {
      return seg.conditions as AutomationConditions
    }
  }
  if (campaign.filters && typeof campaign.filters === 'object') {
    return campaign.filters
  }
  return null
}

type Admin = ReturnType<typeof getAdminSupabase>

function emailKey(email: string): string {
  return email.trim().toLowerCase()
}

async function loadAlreadySent(admin: Admin, campaignId: string) {
  const userIds = new Set<string>()
  const emails = new Set<string>()
  let total = 0
  const pageSize = 1000
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await admin
      .from('email_logs')
      .select('id, user_id, recipient_email')
      .eq('campaign_id', campaignId)
      .eq('status', 'sent')
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1)
    if (error) throw new Error(`Could not check who already received this email: ${error.message}`)
    for (const row of (data ?? []) as { user_id: string | null; recipient_email: string | null }[]) {
      total += 1
      if (row.user_id) userIds.add(row.user_id)
      if (row.recipient_email) emails.add(emailKey(row.recipient_email))
    }
    if ((data?.length ?? 0) < pageSize) break
  }
  return { userIds, emails, total }
}

function idempotencyKeyFor(campaignId: string, email: string): string {
  const hash = createHash('sha256').update(emailKey(email)).digest('hex').slice(0, 32)
  return `campaign/${campaignId}/${hash}`
}

/**
 * Send a campaign. Claims it atomically, skips anyone already sent,
 * and leaves it scheduled for a later run if the limit or time budget runs out.
 */
export async function runCampaignSend(
  campaignId: string,
  options: { deadline?: number; maxPerRun?: number; delayMs?: number; resumeStuck?: boolean } = {}
): Promise<RunResult> {
  const deadline = options.deadline ?? Date.now() + RUN_BUDGET_MS
  const maxPerRun = options.maxPerRun ?? MAX_CAMPAIGN_PER_RUN
  const delayMs = options.delayMs ?? DELAY_BETWEEN_SENDS_MS
  const result: RunResult = {
    sent: 0,
    skipped: 0,
    failed: 0,
    errors: [],
    limitReached: false,
  }

  const admin = getAdminSupabase()

  if (!checkFooterAddress(await getEmailFooterAddress()).ok) {
    result.errors.push(MISSING_FOOTER_MESSAGE)
    return result
  }

  try {
    createUnsubscribeToken('preflight')
  } catch (err) {
    console.error('[runCampaignSend] Unsubscribe secret missing:', err)
    result.errors.push('Unsubscribe links are not set up, so this email was not sent.')
    return result
  }

  if (options.resumeStuck) {
    await admin
      .from('email_campaigns')
      .update({ status: 'scheduled', scheduled_at: new Date().toISOString() })
      .eq('id', campaignId)
      .eq('status', 'sending')
      .lt('started_at', new Date(Date.now() - STUCK_AFTER_MS).toISOString())
  }

  const { data: claimed, error: claimError } = await admin
    .from('email_campaigns')
    .update({ status: 'sending', started_at: new Date().toISOString(), completed_at: null })
    .eq('id', campaignId)
    .in('status', CLAIMABLE_STATUSES)
    .select('*')

  if (claimError) {
    console.error('[runCampaignSend] claim', claimError)
    result.errors.push('Could not start this email')
    return result
  }

  const campaign = claimed?.[0] as CampaignRow | undefined
  if (!campaign) {
    const { data: existing } = await admin
      .from('email_campaigns')
      .select('status')
      .eq('id', campaignId)
      .maybeSingle()
    result.errors.push(existing ? `Cannot send campaign in status: ${existing.status}` : 'Campaign not found')
    return result
  }

  const finish = async (patch: Record<string, unknown>) => {
    const { error } = await admin.from('email_campaigns').update(patch).eq('id', campaignId)
    if (error) console.error('[runCampaignSend] update', error)
  }
  const fail = async (message: string, patch: Record<string, unknown> = {}) => {
    result.errors.push(message)
    await finish({ status: 'failed', completed_at: new Date().toISOString(), ...patch })
    return result
  }

  const campaignHtml =
    typeof campaign.html_content === 'string' && campaign.html_content.trim()
      ? campaign.html_content
      : null

  const { data: template } = await admin
    .from('email_templates')
    .select('subject, html_content')
    .eq('slug', campaign.template_slug)
    .maybeSingle()

  const rawHtml = campaignHtml || template?.html_content || null
  if (!rawHtml) return fail(`Template not found: ${campaign.template_slug}`)
  const htmlSource = addUtmToEmailHtml(rawHtml, campaign.name || campaignId)

  let recipients: CampaignRecipient[]
  let already: Awaited<ReturnType<typeof loadAlreadySent>>
  try {
    const filters = await resolveCampaignFilters(admin, campaign)
    recipients = await resolveCampaignRecipients(admin, audienceFromFilters(campaign.filters), filters)
    already = await loadAlreadySent(admin, campaignId)
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Failed to fetch recipients')
  }

  if (recipients.length === 0 && already.total === 0) {
    return fail('No recipients matched. Campaigns only go to people who opted in.', {
      audience_count: 0,
      sent_count: 0,
      failed_count: 0,
    })
  }

  const pending = recipients.filter(
    (r) => !(r.userId && already.userIds.has(r.userId)) && !already.emails.has(emailKey(r.email))
  )
  result.skipped += recipients.length - pending.length
  const audienceCount = already.total + pending.length
  const totalSent = () => already.total + result.sent

  await finish({ audience_count: audienceCount, sent_count: already.total, failed_count: 0 })

  const rawSubject =
    (typeof campaign.subject === 'string' && campaign.subject.trim()) ||
    template?.subject ||
    campaign.name
  const from = buildFromAddress(campaign.from_name || 'Sophie at FIBI', campaign.from_email)
  const replyTo =
    typeof campaign.reply_to === 'string' && campaign.reply_to.trim()
      ? campaign.reply_to.trim()
      : undefined

  for (const recipient of pending) {
    if (result.sent + result.failed >= maxPerRun || Date.now() >= deadline) {
      result.limitReached = true
      result.errors.push(`Partly sent: ${totalSent()} of ${audienceCount}. The rest will follow.`)
      break
    }

    const log = {
      user_id: recipient.userId,
      recipient_email: recipient.email,
      template_slug: campaign.template_slug,
      automation_id: null,
      campaign_id: campaignId,
    }

    let resendData: { id?: string } | undefined
    try {
      const unsubscribe =
        recipient.kind === 'account'
          ? { userId: recipient.userId }
          : {
              unsubscribeUrl: buildMailingListUnsubscribeUrl(recipient.unsubscribeToken),
              listUnsubscribeUrl: buildMailingListUnsubscribeApiUrl(recipient.unsubscribeToken),
            }
      resendData = await sendEmail({
        to: recipient.email,
        subject: personalizeEmailContent(rawSubject, { fullName: recipient.fullName }),
        html: withPreheader(
          personalizeEmailContent(htmlSource, { fullName: recipient.fullName }),
          campaign.preview_text
        ),
        from,
        replyTo,
        ...unsubscribe,
        plainTextFromHtml: true,
        idempotencyKey: idempotencyKeyFor(campaignId, recipient.email),
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      result.failed += 1
      result.errors.push(`User ${recipient.email}: ${message}`)
      await admin.from('email_logs').insert({ ...log, status: 'failed', error_detail: message })
      await delay(delayMs)
      continue
    }

    result.sent += 1
    const { error: logError } = await admin.from('email_logs').insert({
      ...log,
      status: 'sent',
      resend_email_id: resendData?.id ?? null,
    })
    if (logError) {
      console.error('[runCampaignSend] email_logs insert', logError)
      return fail('Stopped because a send could not be recorded.', {
        sent_count: totalSent(),
        failed_count: result.failed,
      })
    }
    if (result.sent % 25 === 0) await finish({ sent_count: totalSent() })
    await delay(delayMs)
  }

  if (result.limitReached) {
    await finish({
      status: 'scheduled',
      scheduled_at: new Date().toISOString(),
      sent_count: totalSent(),
      failed_count: result.failed,
      audience_count: audienceCount,
    })
    return result
  }

  await finish({
    status: result.failed > 0 && result.sent === 0 ? 'failed' : 'sent',
    completed_at: new Date().toISOString(),
    sent_count: totalSent(),
    failed_count: result.failed,
    audience_count: audienceCount,
  })

  return result
}

/**
 * Pick up due scheduled campaigns and resume ones stuck in sending.
 */
export async function runDueCampaigns(): Promise<{
  processed: number
  results: { campaignId: string; name: string; result: RunResult }[]
}> {
  const admin = getAdminSupabase()
  const deadline = Date.now() + RUN_BUDGET_MS
  const now = new Date().toISOString()
  const stuckBefore = new Date(Date.now() - STUCK_AFTER_MS).toISOString()

  // Hand stuck campaigns back to the queue. The conditional update means only one caller wins.
  const { error: stuckError } = await admin
    .from('email_campaigns')
    .update({ status: 'scheduled', scheduled_at: now })
    .eq('status', 'sending')
    .lt('started_at', stuckBefore)
  if (stuckError) console.error('[runDueCampaigns] stuck campaigns', stuckError)

  const { data: due, error } = await admin
    .from('email_campaigns')
    .select('id, name')
    .eq('status', 'scheduled')
    .lte('scheduled_at', now)
    .order('scheduled_at', { ascending: true })
    .limit(5)

  if (error) {
    console.error('[runDueCampaigns]', error)
    return { processed: 0, results: [] }
  }

  const results: { campaignId: string; name: string; result: RunResult }[] = []
  for (const row of due ?? []) {
    if (Date.now() >= deadline) break
    const result = await runCampaignSend(row.id, { deadline })
    results.push({ campaignId: row.id, name: row.name, result })
  }

  return { processed: results.length, results }
}
