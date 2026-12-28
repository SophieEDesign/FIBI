import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { refreshEmailStatuses } from '@/lib/email-status-sync'
import type { AutomationConditions } from '@/lib/email-automations'
import { audienceFromFilters, type CampaignAudience } from '@/lib/campaign-options'
import { getEmailFooterAddress } from '@/lib/site-settings'
import { checkFooterAddress } from '@/lib/email-footer-address'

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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth
    const { id } = await params
    const admin = getAdminSupabase()
    const { data: existing } = await admin.from('email_campaigns').select('sent_count').eq('id', id).maybeSingle()
    if ((existing?.sent_count ?? 0) > 0) await refreshEmailStatuses()
    const { data, error } = await admin.from('email_campaigns').select('*').eq('id', id).maybeSingle()
    if (error) {
      return NextResponse.json({ error: 'Failed to load campaign' }, { status: 500 })
    }
    if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const footerAddress = await getEmailFooterAddress()
    const footer = checkFooterAddress(footerAddress)
    return NextResponse.json({
      campaign: data,
      footer_address: footerAddress,
      footer_address_set: footer.ok,
      footer_address_reason: footer.reason ?? null,
    })
  } catch (e) {
    console.error('campaigns/[id] GET', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth
    const { id } = await params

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
    }
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
    }

    const admin = getAdminSupabase()
    const { data: existing } = await admin
      .from('email_campaigns')
      .select('status')
      .eq('id', id)
      .maybeSingle()

    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    if (!['draft', 'scheduled', 'failed'].includes(existing.status)) {
      return NextResponse.json({ error: 'Only draft, scheduled, or failed campaigns can be edited' }, { status: 400 })
    }

    const patch: Record<string, unknown> = {}
    if (typeof body.name === 'string') patch.name = body.name.trim()
    if (typeof body.template_slug === 'string') patch.template_slug = body.template_slug.trim()
    if (body.segment_id === null) {
      patch.segment_id = null
    } else if (typeof body.segment_id === 'string') {
      patch.segment_id = body.segment_id.trim() || null
    }
    if (body.filters !== undefined) {
      patch.filters = parseFilters(body.filters)
    }
    if (body.scheduled_at === null) {
      patch.scheduled_at = null
    } else if (typeof body.scheduled_at === 'string') {
      patch.scheduled_at = body.scheduled_at.trim() || null
    }
    if (body.status === 'draft' || body.status === 'scheduled' || body.status === 'cancelled') {
      patch.status = body.status
    }
    if (body.subject !== undefined) {
      patch.subject = typeof body.subject === 'string' ? body.subject.trim() || null : null
    }
    if (body.preview_text !== undefined) {
      patch.preview_text =
        typeof body.preview_text === 'string' ? body.preview_text.trim() || null : null
    }
    if (body.from_name !== undefined) {
      patch.from_name = typeof body.from_name === 'string' ? body.from_name.trim() || null : null
    }
    if (body.from_email !== undefined) {
      patch.from_email = typeof body.from_email === 'string' ? body.from_email.trim() || null : null
    }
    if (body.reply_to !== undefined) {
      patch.reply_to = typeof body.reply_to === 'string' ? body.reply_to.trim() || null : null
    }
    if (body.html_content !== undefined) {
      patch.html_content =
        typeof body.html_content === 'string' ? body.html_content : null
    }
    if (Array.isArray(body.modules_json) || body.modules_json === null) {
      patch.modules_json = body.modules_json
    }

    // When switching template without explicit html, snapshot the new template body
    if (
      typeof body.template_slug === 'string' &&
      body.template_slug.trim() &&
      body.html_content === undefined
    ) {
      const { data: template } = await admin
        .from('email_templates')
        .select('subject, html_content, modules_json')
        .eq('slug', body.template_slug.trim())
        .maybeSingle()
      if (template?.html_content) {
        patch.html_content = template.html_content
        if (body.subject === undefined && template.subject) {
          patch.subject = template.subject
        }
      }
      if (body.modules_json === undefined && Array.isArray(template?.modules_json)) {
        patch.modules_json = template.modules_json
      }
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 })
    }

    const { data, error } = await admin
      .from('email_campaigns')
      .update(patch)
      .eq('id', id)
      .in('status', ['draft', 'scheduled', 'failed'])
      .select('*')
      .single()

    if (error) {
      console.error('campaigns/[id] PATCH', error)
      return NextResponse.json({ error: 'Failed to update campaign' }, { status: 500 })
    }

    return NextResponse.json({ campaign: data })
  } catch (e) {
    console.error('campaigns/[id] PATCH', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth
    const { id } = await params
    const admin = getAdminSupabase()

    const { data: existing } = await admin
      .from('email_campaigns')
      .select('status')
      .eq('id', id)
      .maybeSingle()

    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    if (existing.status === 'sending') {
      return NextResponse.json({ error: 'Cannot delete a sending campaign' }, { status: 400 })
    }

    const { error } = await admin.from('email_campaigns').delete().eq('id', id)
    if (error) {
      return NextResponse.json({ error: 'Failed to delete campaign' }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('campaigns/[id] DELETE', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
