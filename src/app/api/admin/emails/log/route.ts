import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { loadDeliverySyncHealth, refreshEmailStatuses } from '@/lib/email-status-sync'

export const dynamic = 'force-dynamic'

type EmailLogRow = {
  id: string
  user_id: string | null
  recipient_email: string | null
  template_slug: string
  automation_id: string | null
  campaign_id: string | null
  sent_at: string
  status: string
  resend_email_id: string | null
  opened_at: string | null
  bounced_at: string | null
  complained_at: string | null
  delivered_at: string | null
  unsubscribed_at: string | null
  error_detail?: string | null
}

/**
 * GET /api/admin/emails/log
 * Query: template_slug, limit (default 100), offset (default 0)
 * Returns sent emails with engagement fields + clicks count.
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth

    const { searchParams } = request.nextUrl
    const templateSlug = searchParams.get('template_slug')?.trim() || undefined
    const campaignId = searchParams.get('campaign_id')?.trim() || undefined
    const automationId = searchParams.get('automation_id')?.trim() || undefined
    const userId = searchParams.get('user_id')?.trim() || undefined
    const outcome = searchParams.get('outcome')?.trim() || undefined
    const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') ?? '100', 10) || 100))
    const offset = Math.max(0, parseInt(searchParams.get('offset') ?? '0', 10) || 0)
    const statusFilter = searchParams.get('status')?.trim()

    await refreshEmailStatuses()
    const admin = getAdminSupabase()

    type LogQueryResult = {
      data: EmailLogRow[] | null
      error: { message?: string } | null
      count: number | null
    }

    const buildLogQuery = (columns: string) => {
      let query = admin.from('email_logs').select(columns, { count: 'exact' })
      if (templateSlug) query = query.eq('template_slug', templateSlug)
      if (campaignId) query = query.eq('campaign_id', campaignId)
      if (automationId) query = query.eq('automation_id', automationId)
      if (userId) query = query.eq('user_id', userId)
      if (statusFilter === 'sent' || statusFilter === 'failed') query = query.eq('status', statusFilter)
      if (outcome === 'opened') query = query.not('opened_at', 'is', null)
      if (outcome === 'bounced') query = query.not('bounced_at', 'is', null)
      if (outcome === 'unsubscribed') query = query.not('unsubscribed_at', 'is', null)
      return query.order('sent_at', { ascending: false }).range(offset, offset + limit - 1)
    }

    // Prefer error_detail (migration 054); fall back if the column is not on this DB yet
    let logs: EmailLogRow[] | null = null
    let total: number | null = null

    const withDetail = (await buildLogQuery(
      'id, user_id, recipient_email, template_slug, automation_id, campaign_id, sent_at, status, resend_email_id, opened_at, bounced_at, complained_at, delivered_at, unsubscribed_at, error_detail'
    )) as LogQueryResult

    if (
      withDetail.error &&
      typeof withDetail.error.message === 'string' &&
      withDetail.error.message.includes('error_detail')
    ) {
      const withoutDetail = (await buildLogQuery(
        'id, user_id, recipient_email, template_slug, automation_id, campaign_id, sent_at, status, resend_email_id, opened_at, bounced_at, complained_at, delivered_at, unsubscribed_at'
      )) as LogQueryResult
      if (withoutDetail.error) {
        console.error('Error fetching email log:', withoutDetail.error)
        return NextResponse.json({ error: 'Failed to fetch log' }, { status: 500 })
      }
      logs = withoutDetail.data ?? []
      total = withoutDetail.count
    } else if (withDetail.error) {
      console.error('Error fetching email log:', withDetail.error)
      return NextResponse.json({ error: 'Failed to fetch log' }, { status: 500 })
    } else {
      logs = withDetail.data ?? []
      total = withDetail.count
    }

    const logIds = logs.map((r) => r.id)
    const clickCounts = new Map<string, number>()

    if (logIds.length > 0) {
      const { data: clicks } = await admin
        .from('email_link_clicks')
        .select('email_log_id')
        .in('email_log_id', logIds)
      clicks?.forEach((c: { email_log_id: string }) => {
        clickCounts.set(c.email_log_id, (clickCounts.get(c.email_log_id) ?? 0) + 1)
      })
    }

    // Aggregate rates over recent window (last 30 days of sent)
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    const { data: recent } = await admin
      .from('email_logs')
      .select('id, status, opened_at, bounced_at, unsubscribed_at')
      .eq('status', 'sent')
      .gte('sent_at', since)

    const recentIds = (recent ?? []).map((r: { id: string }) => r.id)
    let recentClicks = 0
    if (recentIds.length > 0) {
      const { count: clickTotal } = await admin
        .from('email_link_clicks')
        .select('id', { count: 'exact', head: true })
        .in('email_log_id', recentIds)
      recentClicks = clickTotal ?? 0
    }

    const sent30 = recent?.length ?? 0
    const opened30 = (recent ?? []).filter((r: { opened_at: string | null }) => r.opened_at).length
    const bounced30 = (recent ?? []).filter((r: { bounced_at: string | null }) => r.bounced_at).length
    const unsub30 = (recent ?? []).filter((r: { unsubscribed_at: string | null }) => r.unsubscribed_at).length

    const userIds = [...new Set(logs.map((r) => r.user_id).filter((id): id is string => Boolean(id)))]
    const emailByUser = new Map<string, string | null>()
    const nameByUser = new Map<string, string | null>()

    if (userIds.length > 0) {
      const { data: profiles } = await admin
        .from('profiles')
        .select('id, full_name')
        .in('id', userIds)
      profiles?.forEach((p: { id: string; full_name: string | null }) => {
        const name = typeof p.full_name === 'string' ? p.full_name.trim() : ''
        nameByUser.set(p.id, name || null)
      })

      const needsAuthLookup = userIds.filter((uid) => {
        const hasEmail = logs.some((r) => r.user_id === uid && r.recipient_email)
        return !hasEmail || !nameByUser.get(uid)
      })

      await Promise.all(
        needsAuthLookup.map(async (uid) => {
          try {
            const { data, error } = await admin.auth.admin.getUserById(uid)
            if (error || !data?.user) return
            if (!logs.some((r) => r.user_id === uid && r.recipient_email)) {
              emailByUser.set(uid, data.user.email ?? null)
            }
            if (!nameByUser.get(uid)) {
              const meta = data.user.user_metadata as Record<string, unknown> | undefined
              const fromMeta =
                (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
                (typeof meta?.name === 'string' && meta.name.trim()) ||
                ''
              if (fromMeta) nameByUser.set(uid, fromMeta)
            }
          } catch {
            /* ignore missing auth users */
          }
        })
      )
    }

    const items = logs.map((row) => {
      const resolvedEmail = row.recipient_email ?? (row.user_id ? emailByUser.get(row.user_id) : null) ?? null
      return {
        id: row.id,
        user_id: row.user_id,
        recipient_email: resolvedEmail,
        recipient_name: (row.user_id ? nameByUser.get(row.user_id) : null) ?? null,
        template_slug: row.template_slug,
        automation_id: row.automation_id ?? null,
        campaign_id: row.campaign_id ?? null,
        sent_at: row.sent_at,
        status: row.status,
        resend_email_id: row.resend_email_id ?? null,
        opened_at: row.opened_at ?? null,
        bounced_at: row.bounced_at ?? null,
        complained_at: row.complained_at ?? null,
        delivered_at: row.delivered_at ?? null,
        unsubscribed_at: row.unsubscribed_at ?? null,
        error_detail: row.error_detail ?? null,
        clicks: clickCounts.get(row.id) ?? 0,
      }
    })

    return NextResponse.json({
      logs: items,
      delivery_sync_ok: (await loadDeliverySyncHealth()).ok,
      total: typeof total === 'number' ? total : items.length,
      limit,
      offset,
      stats: {
        window_days: 30,
        sent: sent30,
        opened: opened30,
        clicked: recentClicks,
        bounced: bounced30,
        unsubscribed: unsub30,
        open_rate: sent30 > 0 ? opened30 / sent30 : null,
        click_rate: sent30 > 0 ? recentClicks / sent30 : null,
        bounce_rate: sent30 > 0 ? bounced30 / sent30 : null,
        unsub_rate: sent30 > 0 ? unsub30 / sent30 : null,
      },
    })
  } catch (e) {
    console.error('admin/emails/log', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
