import { isMissingSchema } from '@/lib/schema-errors'
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'

export const dynamic = 'force-dynamic'

/**
 * GET /api/admin/emails/campaigns/[id]/report
 * Aggregates delivery metrics + top clicked URLs for a campaign.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth

    const { id } = await params
    const admin = getAdminSupabase()

    const columns =
      'id, name, status, audience_count, sent_count, failed_count, opened_count, clicked_count, bounced_count, unsubscribed_count, completed_at, template_slug'
    const loadCampaign = (select: string) => admin.from('email_campaigns').select(select).eq('id', id).maybeSingle()
    let result = await loadCampaign(`${columns}, complained_count`)
    if (isMissingSchema(result.error)) result = await loadCampaign(columns)
    const error = result.error
    const campaign = result.data as unknown as (Record<string, unknown> & {
      sent_count: number
      failed_count: number
      audience_count: number
      opened_count: number
      clicked_count: number
      bounced_count: number
      complained_count?: number
      unsubscribed_count: number
    }) | null

    if (error || !campaign) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    const { data: logs } = await admin
      .from('email_logs')
      .select('id, status, recipient_email, user_id, opened_at, bounced_at, complained_at')
      .eq('campaign_id', id)
      .order('sent_at', { ascending: false })
      .limit(200)

    const logIds = (logs ?? []).map((l) => l.id).filter(Boolean)
    let topLinks: { url: string; clicks: number }[] = []

    if (logIds.length > 0) {
      const { data: clicks } = await admin
        .from('email_link_clicks')
        .select('link_url, email_log_id')
        .in('email_log_id', logIds)

      const counts = new Map<string, number>()
      for (const row of clicks ?? []) {
        const url = typeof row.link_url === 'string' ? row.link_url : ''
        if (!url) continue
        counts.set(url, (counts.get(url) ?? 0) + 1)
      }
      topLinks = [...counts.entries()]
        .map(([url, clicks]) => ({ url, clicks }))
        .sort((a, b) => b.clicks - a.clicks)
        .slice(0, 20)
    }

    const delivered = (logs ?? []).filter((l) =>
      ['sent', 'delivered', 'opened', 'clicked'].includes(l.status)
    ).length

    return NextResponse.json({
      campaign,
      metrics: {
        sent: campaign.sent_count,
        failed: campaign.failed_count,
        audience: campaign.audience_count,
        opened: campaign.opened_count,
        clicked: campaign.clicked_count,
        bounced: campaign.bounced_count,
        complained: campaign.complained_count ?? 0,
        unsubscribed: campaign.unsubscribed_count,
        delivered,
      },
      topLinks,
      recentRecipients: (logs ?? []).slice(0, 50).map((l) => ({
        email: l.recipient_email,
        userId: l.user_id,
        status: l.status,
        openedAt: l.opened_at,
        bouncedAt: l.bounced_at,
        complainedAt: l.complained_at,
      })),
    })
  } catch (e) {
    console.error('campaign report', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
