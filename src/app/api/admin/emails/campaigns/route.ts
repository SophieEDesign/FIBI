import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { loadDeliverySyncHealth, refreshEmailStatuses } from '@/lib/email-status-sync'
import { checkFooterAddress } from '@/lib/email-footer-address'
import type { AutomationConditions } from '@/lib/email-automations'
import { audienceFromFilters, type CampaignAudience } from '@/lib/campaign-options'
import { getEmailFooterAddress } from '@/lib/site-settings'

export const dynamic = 'force-dynamic'

type CampaignFilters = AutomationConditions & { audience?: CampaignAudience }

function parseFilters(raw: unknown): CampaignFilters | null {
  if (!raw || typeof raw !== 'object') return null
  const f = raw as Record<string, unknown>
  const filters: CampaignFilters = {}
  const audience = audienceFromFilters(f)
  if (audience !== 'accounts') filters.audience = audience
  if (typeof f.confirmed === 'boolean') filters.confirmed = f.confirmed
  if (typeof f.places_count_gt === 'number') filters.places_count_gt = f.places_count_gt
  if (typeof f.places_count_lt === 'number') filters.places_count_lt = f.places_count_lt
  if (typeof f.itineraries_count_gt === 'number') filters.itineraries_count_gt = f.itineraries_count_gt
  if (typeof f.last_login_days_gt === 'number') filters.last_login_days_gt = f.last_login_days_gt
  if (typeof f.created_days_gt === 'number') filters.created_days_gt = f.created_days_gt
  if (typeof f.created_days_lt === 'number') filters.created_days_lt = f.created_days_lt
  if (typeof f.founding_followup_sent === 'boolean') filters.founding_followup_sent = f.founding_followup_sent
  return Object.keys(filters).length ? filters : null
}

function optionalString(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t || null
}

/**
 * GET /api/admin/emails/campaigns
 * POST — create draft/scheduled campaign (Mailchimp-style setup fields supported)
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth

    await refreshEmailStatuses()
    const admin = getAdminSupabase()
    const { data, error } = await admin
      .from('email_campaigns')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('campaigns GET', error)
      return NextResponse.json({ error: 'Failed to load campaigns' }, { status: 500 })
    }

    const footer = checkFooterAddress(await getEmailFooterAddress())
    const sync = await loadDeliverySyncHealth()
    return NextResponse.json({
      campaigns: data ?? [],
      footer_address_set: footer.ok,
      footer_address_reason: footer.reason ?? null,
      delivery_sync_ok: sync.ok,
    })
  } catch (e) {
    console.error('campaigns GET', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth

    let body: {
      name?: string
      template_slug?: string
      segment_id?: string | null
      filters?: unknown
      scheduled_at?: string | null
      status?: string
      subject?: string | null
      preview_text?: string | null
      from_name?: string | null
      from_email?: string | null
      reply_to?: string | null
      html_content?: string | null
      modules_json?: unknown
      start_from?: string
      board_id?: string | null
    }
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
    }

    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const templateSlug = typeof body.template_slug === 'string' ? body.template_slug.trim() : ''
    if (!name || !templateSlug) {
      return NextResponse.json({ error: 'name and template_slug are required' }, { status: 400 })
    }

    const scheduledAt =
      typeof body.scheduled_at === 'string' && body.scheduled_at.trim()
        ? body.scheduled_at.trim()
        : null
    let status = body.status === 'scheduled' ? 'scheduled' : 'draft'
    if (scheduledAt && status === 'draft') status = 'scheduled'
    if (status === 'scheduled' && !scheduledAt) {
      return NextResponse.json({ error: 'scheduled_at is required when scheduling' }, { status: 400 })
    }

    const admin = getAdminSupabase()
    const { data: template } = await admin
      .from('email_templates')
      .select('slug, subject, html_content, modules_json')
      .eq('slug', templateSlug)
      .maybeSingle()
    if (!template) {
      return NextResponse.json({ error: 'Template not found' }, { status: 400 })
    }

    const segmentId =
      typeof body.segment_id === 'string' && body.segment_id.trim() ? body.segment_id.trim() : null

    if (body.start_from === 'board_digest') {
      const { buildBoardDigest } = await import('@/lib/board-digest')
      const digest = await buildBoardDigest(admin, optionalString(body.board_id))
      if (!digest) {
        return NextResponse.json({ error: 'That board is no longer available. Choose another.' }, { status: 400 })
      }
      body.subject = digest.subject
      body.preview_text = digest.previewText
      body.html_content = digest.html
      body.modules_json = digest.modules
    }

    const subject = optionalString(body.subject) ?? template.subject
    const htmlContent = optionalString(body.html_content) ?? template.html_content ?? null
    const modulesJson = Array.isArray(body.modules_json)
      ? body.modules_json
      : Array.isArray(template.modules_json)
        ? template.modules_json
        : null

    const { data, error } = await admin
      .from('email_campaigns')
      .insert({
        name,
        template_slug: templateSlug,
        segment_id: segmentId,
        filters: segmentId
          ? parseFilters({ audience: audienceFromFilters(body.filters) })
          : parseFilters(body.filters),
        status,
        scheduled_at: scheduledAt,
        subject,
        preview_text: optionalString(body.preview_text),
        from_name: optionalString(body.from_name) ?? 'Sophie at FIBI',
        from_email: optionalString(body.from_email) ?? 'hello@fibi.world',
        reply_to: optionalString(body.reply_to),
        html_content: htmlContent,
        ...(modulesJson ? { modules_json: modulesJson } : {}),
      })
      .select('*')
      .single()

    if (error) {
      console.error('campaigns POST', error)
      return NextResponse.json({ error: 'Failed to create campaign' }, { status: 500 })
    }

    return NextResponse.json({ campaign: data }, { status: 201 })
  } catch (e) {
    console.error('campaigns POST', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
