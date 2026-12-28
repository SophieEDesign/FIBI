import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { personalizeEmailContent } from '@/lib/email-personalize'
import { sendEmail } from '@/lib/resend'
import { findAccountIdByEmail } from '@/lib/admin-manual-email'
import { addUtmToEmailHtml } from '@/lib/email-utm'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/emails/campaigns/[id]/send-test
 * Body: { to: string }
 * Sends a test using campaign-owned HTML (falls back to template).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth

    const { id } = await params
    if (!id) {
      return NextResponse.json({ error: 'Campaign id required' }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    const to = typeof body.to === 'string' ? body.to.trim() : ''
    if (!to || !to.includes('@')) {
      return NextResponse.json({ error: 'Valid email address required in body.to' }, { status: 400 })
    }

    const admin = getAdminSupabase()
    const { data: campaign, error } = await admin
      .from('email_campaigns')
      .select(
        'name, subject, preview_text, from_name, from_email, reply_to, html_content, template_slug'
      )
      .eq('id', id)
      .maybeSingle()

    if (error || !campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
    }

    let html =
      typeof campaign.html_content === 'string' && campaign.html_content.trim()
        ? campaign.html_content
        : null
    let subjectBase =
      typeof campaign.subject === 'string' && campaign.subject.trim()
        ? campaign.subject
        : null

    if (!html || !subjectBase) {
      const { data: template } = await admin
        .from('email_templates')
        .select('subject, html_content')
        .eq('slug', campaign.template_slug)
        .maybeSingle()
      if (!html) html = template?.html_content ?? null
      if (!subjectBase) subjectBase = template?.subject ?? campaign.name
    }

    if (!html) {
      return NextResponse.json({ error: 'Campaign has no email content' }, { status: 400 })
    }

    const preview = campaign.preview_text?.trim()
    const withPre = preview
      ? `<div style="display:none;font-size:1px;color:#fff;max-height:0;overflow:hidden;">${preview.replace(/</g, '')}</div>${html}`
      : html

    const fromName = (campaign.from_name || 'Sophie at FIBI').replace(/[<>]/g, '')
    const fromEmail = (campaign.from_email || 'hello@fibi.world').replace(/[<>]/g, '')
    const from = `${fromName} <${fromEmail}>`
    const replyTo =
      typeof campaign.reply_to === 'string' && campaign.reply_to.trim()
        ? campaign.reply_to.trim()
        : undefined

    const userId = await findAccountIdByEmail(admin, to)
    await sendEmail({
      to,
      subject: personalizeEmailContent(`[Test] ${subjectBase}`, { firstName: 'there' }),
      html: personalizeEmailContent(addUtmToEmailHtml(withPre, campaign.name || id), {
        firstName: 'there',
      }),
      from,
      replyTo,
      ...(userId ? { userId } : { previewUnsubscribe: true }),
      plainTextFromHtml: true,
    })

    return NextResponse.json({ success: true, message: `Test email sent to ${to}` })
  } catch (err) {
    console.error('campaign send-test:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
