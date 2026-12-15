import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/emails/campaigns/[id]/copy
 * Duplicate a campaign as a new draft with its own HTML snapshot (does not clone templates).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth

    const { id } = await params
    const admin = getAdminSupabase()

    const { data: source, error: findError } = await admin
      .from('email_campaigns')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (findError) {
      console.error('campaigns copy find', findError)
      return NextResponse.json({ error: 'Failed to load campaign' }, { status: 500 })
    }
    if (!source) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    // Prefer campaign-owned snapshot; fall back to linked template body
    let htmlContent =
      typeof source.html_content === 'string' && source.html_content.trim()
        ? source.html_content
        : null
    let subjectFallback: string | null = null

    if (!htmlContent || !(typeof source.subject === 'string' && source.subject.trim())) {
      const { data: template } = await admin
        .from('email_templates')
        .select('subject, html_content')
        .eq('slug', source.template_slug)
        .maybeSingle()
      if (!htmlContent) htmlContent = template?.html_content ?? null
      subjectFallback = template?.subject ?? null
    }

    const baseName = typeof source.name === 'string' ? source.name.trim() : 'Campaign'
    const copyName = baseName.toLowerCase().startsWith('copy of ')
      ? baseName
      : `Copy of ${baseName}`

    const campaignSubject =
      (typeof source.subject === 'string' && source.subject.trim()) ||
      subjectFallback ||
      copyName

    const { data: created, error: insertError } = await admin
      .from('email_campaigns')
      .insert({
        name: copyName,
        template_slug: source.template_slug,
        segment_id: source.segment_id,
        filters: source.filters,
        status: 'draft',
        scheduled_at: null,
        started_at: null,
        completed_at: null,
        audience_count: 0,
        sent_count: 0,
        failed_count: 0,
        opened_count: 0,
        clicked_count: 0,
        bounced_count: 0,
        unsubscribed_count: 0,
        subject: campaignSubject,
        preview_text: source.preview_text,
        from_name: source.from_name,
        from_email: source.from_email,
        reply_to: source.reply_to ?? null,
        html_content: htmlContent,
        modules_json: Array.isArray(source.modules_json) ? source.modules_json : null,
      })
      .select('*')
      .single()

    if (insertError) {
      console.error('campaigns copy insert', insertError)
      return NextResponse.json({ error: 'Failed to copy campaign' }, { status: 500 })
    }

    return NextResponse.json({ campaign: created }, { status: 201 })
  } catch (e) {
    console.error('campaigns/[id]/copy', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
