import { createHash } from 'crypto'
import { after } from 'next/server'
import { getAdminSupabase } from '@/lib/admin'
import { isMissingSchema } from '@/lib/schema-errors'
import { applyGuestSuppression, applyMarketingUnsubscribe } from '@/lib/marketing-unsubscribe'

/**
 * Pulls each recent email's latest Resend status into email_logs.
 * Works without a Resend webhook. Resend only reports the latest event, with no event time,
 * so the timestamps recorded here are the send time.
 */

const WINDOW_DAYS = 30
const RESEND_PAGE = 100
const MAX_RESEND_PAGES = 40
const RESEND_GAP_MS = 550
const DB_PAGE = 1000
const IN_CHUNK = 100
const REFRESH_EVERY_MS = 5 * 60 * 1000
const REFRESH_WAIT_MS = 6000

type Admin = ReturnType<typeof getAdminSupabase>

type ResendEmail = { id: string; created_at?: string; last_event?: string; to?: string[] }

type Stamp = 'delivered_at' | 'opened_at' | 'bounced_at' | 'complained_at'

type LogRow = {
  id: string
  user_id: string | null
  recipient_email: string | null
  campaign_id: string | null
  resend_email_id: string
  sent_at: string
} & Record<Stamp, string | null>

export type StatusSyncResult = { checked: number; updated: number; campaigns: number }

const LOG_COLUMNS =
  'id, user_id, recipient_email, campaign_id, resend_email_id, sent_at, delivered_at, opened_at, bounced_at, complained_at'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

function parseResendDate(value: string | undefined): number {
  if (!value) return NaN
  // Resend sends "2026-12-11 13:12:19.953000+00".
  return Date.parse(value.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'))
}

/** One stable id per log, so overlapping syncs cannot record the same click twice. */
function clickIdFor(logId: string): string {
  const h = createHash('sha256').update(`fibi-email-click:${logId}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}

async function loadRecentLogs(admin: Admin, since: string): Promise<LogRow[]> {
  const rows: LogRow[] = []
  for (let from = 0; ; from += DB_PAGE) {
    const { data, error } = await admin
      .from('email_logs')
      .select(LOG_COLUMNS)
      .eq('status', 'sent')
      .not('resend_email_id', 'is', null)
      .gte('sent_at', since)
      .order('sent_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + DB_PAGE - 1)
    if (error) throw new Error(`Could not read email logs: ${error.message}`)
    rows.push(...((data ?? []) as LogRow[]))
    if ((data?.length ?? 0) < DB_PAGE) return rows
  }
}

async function fetchResendPage(apiKey: string, cursor: string | null) {
  const url = new URL('https://api.resend.com/emails')
  url.searchParams.set('limit', String(RESEND_PAGE))
  if (cursor) url.searchParams.set('after', cursor)

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
    if (res.status === 429 && attempt < 2) {
      await sleep(1100)
      continue
    }
    if (!res.ok) throw new Error(`Resend returned ${res.status} when listing emails`)
    return (await res.json()) as { data?: ResendEmail[]; has_more?: boolean }
  }
}

async function loadResendStatuses(apiKey: string, oldestSent: number) {
  const statuses = new Map<string, ResendEmail>()
  let cursor: string | null = null
  for (let page = 0; page < MAX_RESEND_PAGES; page++) {
    if (page > 0) await sleep(RESEND_GAP_MS)
    const { data = [], has_more } = await fetchResendPage(apiKey, cursor)
    for (const email of data) statuses.set(email.id, email)
    const last = data[data.length - 1]
    if (!has_more || !last) break
    if (parseResendDate(last.created_at) < oldestSent - 10 * 60 * 1000) break
    cursor = last.id
  }
  return statuses
}

async function loadClickedLogIds(admin: Admin, logIds: string[]): Promise<Set<string>> {
  const clicked = new Set<string>()
  for (const ids of chunks(logIds, IN_CHUNK)) {
    for (let from = 0; ; from += DB_PAGE) {
      const { data, error } = await admin
        .from('email_link_clicks')
        .select('id, email_log_id')
        .in('email_log_id', ids)
        .order('id', { ascending: true })
        .range(from, from + DB_PAGE - 1)
      if (error) throw new Error(`Could not read email clicks: ${error.message}`)
      for (const row of (data ?? []) as { email_log_id: string }[]) clicked.add(row.email_log_id)
      if ((data?.length ?? 0) < DB_PAGE) break
    }
  }
  return clicked
}

function stampsFor(event: string | undefined): Stamp[] {
  switch (event) {
    case 'delivered':
      return ['delivered_at']
    case 'opened':
    case 'clicked':
      return ['delivered_at', 'opened_at']
    case 'bounced':
    case 'suppressed':
      return ['bounced_at']
    case 'complained':
      return ['delivered_at', 'complained_at']
    default:
      return []
  }
}

async function suppress(log: LogRow, source: 'bounce' | 'complaint', fallback?: string) {
  const email = log.recipient_email || fallback
  if (log.user_id) {
    const result = await applyMarketingUnsubscribe(log.user_id, source)
    if (result.ok) return true
    // The account may be gone. Fall back to the address it was sent to.
  }
  return email ? (await applyGuestSuppression(email, source)).ok : false
}

async function refreshCampaignCounts(admin: Admin, campaignId: string) {
  const logs: { id: string; opened_at: string | null; bounced_at: string | null; complained_at: string | null }[] = []
  for (let from = 0; ; from += DB_PAGE) {
    const { data, error } = await admin
      .from('email_logs')
      .select('id, opened_at, bounced_at, complained_at')
      .eq('campaign_id', campaignId)
      .eq('status', 'sent')
      .order('id', { ascending: true })
      .range(from, from + DB_PAGE - 1)
    if (error) throw new Error(`Could not count campaign results: ${error.message}`)
    logs.push(...(data ?? []))
    if ((data?.length ?? 0) < DB_PAGE) break
  }
  const clicked = await loadClickedLogIds(admin, logs.map((l) => l.id))
  const counts = {
    opened_count: logs.filter((l) => l.opened_at).length,
    clicked_count: clicked.size,
    bounced_count: logs.filter((l) => l.bounced_at).length,
    complained_count: logs.filter((l) => l.complained_at).length,
  }
  const { data: current, error: readError } = await admin
    .from('email_campaigns')
    .select('opened_count, clicked_count, bounced_count, complained_count')
    .eq('id', campaignId)
    .maybeSingle()
  if (isMissingSchema(readError)) {
    // Before migration 095 there is no complaint column yet.
    const rest = { opened_count: counts.opened_count, clicked_count: counts.clicked_count, bounced_count: counts.bounced_count }
    const { error } = await admin.from('email_campaigns').update(rest).eq('id', campaignId)
    if (error) throw new Error(`Could not save campaign results: ${error.message}`)
    return true
  }
  if (
    current &&
    current.opened_count === counts.opened_count &&
    current.clicked_count === counts.clicked_count &&
    current.bounced_count === counts.bounced_count &&
    current.complained_count === counts.complained_count
  ) {
    return false
  }
  const { error } = await admin.from('email_campaigns').update(counts).eq('id', campaignId)
  if (error) throw new Error(`Could not save campaign results: ${error.message}`)
  return true
}

const KEY_SYNC_OK = 'email_status_sync_last_ok_at'
const KEY_SYNC_ERROR = 'email_status_sync_last_error'
const STALE_AFTER_MS = 48 * 60 * 60 * 1000

/** site_settings can be read by signed-in users, so only a short summary is kept. */
function summariseSyncError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  const resend = message.match(/Resend returned (\d{3})/)
  if (resend) return `Resend returned ${resend[1]}`
  if (message.includes('RESEND_API_KEY')) return 'Resend API key missing'
  return 'Sync failed'
}

async function saveSetting(admin: Admin, key: string, value: string) {
  const { error } = await admin.from('site_settings').upsert({ key, value }, { onConflict: 'key' })
  if (error) console.error('[email-status-sync] could not save status:', error.message)
}

async function recordSync(err?: unknown) {
  try {
    const admin = getAdminSupabase()
    if (err === undefined) {
      await saveSetting(admin, KEY_SYNC_OK, new Date().toISOString())
      await saveSetting(admin, KEY_SYNC_ERROR, '')
    } else {
      await saveSetting(admin, KEY_SYNC_ERROR, summariseSyncError(err))
    }
  } catch (saveErr) {
    console.error('[email-status-sync] could not save status:', saveErr)
  }
}

/** Whether delivery results are coming in from Resend. Never throws. */
export async function loadDeliverySyncHealth(): Promise<{ ok: boolean; reason?: string }> {
  if (!process.env.RESEND_API_KEY) return { ok: false, reason: 'Resend API key missing' }
  try {
    const admin = getAdminSupabase()
    const { data, error } = await admin
      .from('site_settings')
      .select('key, value')
      .in('key', [KEY_SYNC_OK, KEY_SYNC_ERROR])
    if (error) return { ok: true }
    const values = new Map((data ?? []).map((r: { key: string; value: string }) => [r.key, r.value]))
    const lastError = values.get(KEY_SYNC_ERROR)?.trim()
    if (lastError) return { ok: false, reason: lastError }

    const lastOk = Date.parse(values.get(KEY_SYNC_OK) ?? '')
    const cutoff = Date.now() - STALE_AFTER_MS
    if (lastOk >= cutoff) return { ok: true }
    // A sync started just now may still be running.
    if (inFlight) return { ok: true }

    const { count, error: logError } = await admin
      .from('email_logs')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'sent')
      .gte('sent_at', new Date(cutoff).toISOString())
    if (!logError && (count ?? 0) > 0) return { ok: false, reason: 'No sync in the last 48 hours' }
    return { ok: true }
  } catch (err) {
    console.error('[email-status-sync] health:', err)
    return { ok: true }
  }
}

export async function syncEmailStatuses(): Promise<StatusSyncResult> {
  try {
    const result = await runStatusSync()
    await recordSync()
    return result
  } catch (err) {
    await recordSync(err ?? new Error('Sync failed'))
    throw err
  }
}

async function runStatusSync(): Promise<StatusSyncResult> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) throw new Error('RESEND_API_KEY is not set')

  const admin = getAdminSupabase()
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const logs = await loadRecentLogs(admin, since)
  if (logs.length === 0) return { checked: 0, updated: 0, campaigns: 0 }

  const oldest = logs.reduce((min, l) => Math.min(min, Date.parse(l.sent_at)), Infinity)
  const statuses = await loadResendStatuses(apiKey, oldest)
  const matched = logs.filter((l) => statuses.has(l.resend_email_id))

  const clickers = matched.filter((l) => statuses.get(l.resend_email_id)?.last_event === 'clicked')
  const alreadyClicked = await loadClickedLogIds(admin, clickers.map((l) => l.id))

  let updated = 0
  const campaigns = new Set<string>()

  const syncOne = async (log: LogRow) => {
    const email = statuses.get(log.resend_email_id)!
    const event = email.last_event
    const patch: Partial<Record<Stamp, string>> = {}
    for (const stamp of stampsFor(event)) {
      if (!log[stamp]) patch[stamp] = log.sent_at
    }

    // Suppress first. If it fails, leave the stamp empty so the next run tries again.
    if (patch.bounced_at && !(await suppress(log, 'bounce', email.to?.[0]))) delete patch.bounced_at
    if (patch.complained_at && !(await suppress(log, 'complaint', email.to?.[0]))) delete patch.complained_at

    let changed = false
    if (event === 'clicked' && !alreadyClicked.has(log.id)) {
      const { error } = await admin.from('email_link_clicks').insert({
        id: clickIdFor(log.id),
        email_log_id: log.id,
        link_url: '', // Resend's email list doesn't say which link was clicked.
        clicked_at: log.sent_at,
      })
      if (error && error.code !== '23505') {
        console.error('[email-status-sync] click insert:', error)
      } else {
        changed = true
      }
    }

    if (Object.keys(patch).length > 0) {
      const { error } = await admin.from('email_logs').update(patch).eq('id', log.id)
      if (error) console.error('[email-status-sync] log update:', error)
      else changed = true
    }

    if (changed) updated += 1
    // Recount every campaign in range so a failed recount is repaired next time.
    if (log.campaign_id) campaigns.add(log.campaign_id)
  }

  // Bounces and complaints update shared counts, so those run one at a time.
  const needsSuppression = (log: LogRow) =>
    stampsFor(statuses.get(log.resend_email_id)?.last_event).some(
      (s) => s === 'bounced_at' || s === 'complained_at'
    )
  for (const batch of chunks(matched.filter((l) => !needsSuppression(l)), 10)) {
    await Promise.all(batch.map(syncOne))
  }
  for (const log of matched.filter(needsSuppression)) await syncOne(log)

  let refreshed = 0
  for (const id of campaigns) {
    if (await refreshCampaignCounts(admin, id)) refreshed += 1
  }

  return { checked: matched.length, updated, campaigns: refreshed }
}

let inFlight: Promise<StatusSyncResult> | null = null
let lastStarted = 0

/** Refresh results when an admin looks at them, at most every few minutes. Never throws. */
export async function refreshEmailStatuses(): Promise<void> {
  if (!process.env.RESEND_API_KEY) return
  if (!inFlight) {
    if (Date.now() - lastStarted < REFRESH_EVERY_MS) return
    lastStarted = Date.now()
    inFlight = syncEmailStatuses().finally(() => {
      inFlight = null
    })
  }
  const run = inFlight.catch((err) => {
    console.error('[email-status-sync]', err)
  })
  let timer: NodeJS.Timeout | undefined
  const timedOut = await Promise.race([
    run.then(() => false),
    new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(true), REFRESH_WAIT_MS)
    }),
  ])
  clearTimeout(timer)
  if (timedOut) {
    try {
      after(() => run)
    } catch {
      // Outside a request there is nothing to keep alive.
    }
  }
}
