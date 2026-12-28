import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { personalizeEmailContent } from '@/lib/email-personalize'
import { sendEmail } from '@/lib/resend'
import { findAccountIdByEmail } from '@/lib/admin-manual-email'

export const dynamic = 'force-dynamic'

const FROM_EMAIL = 'hello@fibi.world'

/**
 * POST /api/admin/emails/templates/[slug]/send-test — send test email
 * Body: { to: string }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth

    const { slug } = await params
    if (!slug) {
      return NextResponse.json({ error: 'Slug required' }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    const to = typeof body.to === 'string' ? body.to.trim() : ''

    if (!to || !to.includes('@')) {
      return NextResponse.json({ error: 'Valid email address required in body.to' }, { status: 400 })
    }

    const admin = getAdminSupabase()
    const { data: template, error: fetchError } = await admin
      .from('email_templates')
      .select('subject, html_content')
      .eq('slug', slug)
      .single()

    if (fetchError || !template) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 })
    }

    const subject = personalizeEmailContent(`[Test] ${template.subject}`, { firstName: 'there' })
    const html = personalizeEmailContent(template.html_content, { firstName: 'there' })

    const userId = await findAccountIdByEmail(admin, to)
    await sendEmail({
      to,
      subject,
      html,
      from: FROM_EMAIL,
      ...(userId ? { userId } : { previewUnsubscribe: true }),
      plainTextFromHtml: true,
    })

    return NextResponse.json({ success: true, message: `Test email sent to ${to}` })
  } catch (err) {
    console.error('Admin send-test:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
