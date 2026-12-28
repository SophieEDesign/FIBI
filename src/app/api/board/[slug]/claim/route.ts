import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase } from '@/lib/admin'
import { sanitizeBoardClaimInput } from '@/lib/board-claim'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { sendEmail } from '@/lib/resend'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * POST /api/board/[slug]/claim — request to claim a published board.
 * Only boards with claim_enabled accept requests. Claimant emails are never returned.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params
    if (!slug) {
      return NextResponse.json({ error: "That didn't work. Try again." }, { status: 400 })
    }

    const rl = rateLimit(`board-claim:${clientIp(request)}:${slug}`, {
      limit: 6,
      windowMs: 60 * 60 * 1000,
    })
    if (!rl.ok) {
      return NextResponse.json(
        { error: 'Too many tries right now. Come back shortly.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      )
    }

    let rawBody: Record<string, unknown>
    try {
      rawBody = (await request.json()) as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: "That didn't work. Try again." }, { status: 400 })
    }

    const sanitized = sanitizeBoardClaimInput(rawBody)
    if (!sanitized.ok) {
      return NextResponse.json({ error: sanitized.error }, { status: 400 })
    }

    const supabase = await createClient()
    const { data: boards, error: boardError } = await supabase.rpc('get_published_board', {
      slug_param: slug,
    })
    const board = boards?.[0] as
      | { id?: string; name?: string; public_slug?: string; claim_enabled?: boolean }
      | undefined

    if (boardError || !board?.id || board.claim_enabled !== true) {
      return NextResponse.json({ error: "That didn't work. Try again." }, { status: 404 })
    }

    const admin = getAdminSupabase()
    const { error: insertError } = await admin.from('board_claim_requests').insert({
      itinerary_id: board.id,
      claimant_name: sanitized.data.claimant_name,
      claimant_email: sanitized.data.claimant_email,
      claimant_handle: sanitized.data.claimant_handle,
      message: sanitized.data.message,
      status: 'pending',
    })

    if (insertError) {
      console.error('[board-claim] insert', insertError)
      return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
    }

    const notifyTo =
      process.env.BOARD_CLAIMS_NOTIFY_EMAIL?.trim() || 'hello@fibi.world'
    const boardName = board.name || slug
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://fibi.world').replace(/\/$/, '')
    const boardUrl = `${siteUrl}/board/${slug}`
    const claimsUrl = `${siteUrl}/app/admin/moderation?tab=claims`

    try {
      await sendEmail({
        to: notifyTo,
        subject: `Board claim: ${boardName}`,
        html: `
          <p>A creator asked to claim a FIBI board.</p>
          <p><strong>Board:</strong> ${escapeHtml(boardName)}<br />
          <strong>Link:</strong> <a href="${escapeHtml(boardUrl)}">${escapeHtml(boardUrl)}</a></p>
          <p><strong>Name:</strong> ${escapeHtml(sanitized.data.claimant_name)}<br />
          <strong>Email:</strong> ${escapeHtml(sanitized.data.claimant_email)}<br />
          <strong>Handle:</strong> ${escapeHtml(sanitized.data.claimant_handle || '—')}</p>
          ${
            sanitized.data.message
              ? `<p><strong>Message:</strong><br />${escapeHtml(sanitized.data.message)}</p>`
              : ''
          }
          <p>Review this in <a href="${escapeHtml(claimsUrl)}">Admin → Moderation → Claims</a>. Approving credit does not transfer ownership.</p>
        `,
        text: [
          'A creator asked to claim a FIBI board.',
          `Board: ${boardName}`,
          `Link: ${boardUrl}`,
          `Name: ${sanitized.data.claimant_name}`,
          `Email: ${sanitized.data.claimant_email}`,
          `Handle: ${sanitized.data.claimant_handle || '—'}`,
          sanitized.data.message ? `Message: ${sanitized.data.message}` : '',
          `Review this in Admin → Moderation → Claims: ${claimsUrl}`,
        ]
          .filter(Boolean)
          .join('\n'),
        skipUnsubscribeHeaders: true,
      })
    } catch (emailError) {
      console.error('[board-claim] notify email failed', emailError)
    }

    return NextResponse.json({
      success: true,
      message: "Thanks. We'll be in touch if this board is yours.",
    })
  } catch (error) {
    console.error('[board-claim] error', error)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }
}
