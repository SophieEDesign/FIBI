import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { sanitizeBoardCreditInput } from '@/lib/board-claim'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/moderation/board-credit
 * Set claim_enabled and public credit on a published board. Does not change ownership.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  const { user } = auth

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const itineraryId = typeof body.itinerary_id === 'string' ? body.itinerary_id.trim() : ''
  const slug = typeof body.public_slug === 'string' ? body.public_slug.trim() : ''
  if (!itineraryId && !slug) {
    return NextResponse.json({ error: 'Provide a board id or slug.' }, { status: 400 })
  }

  const credit = sanitizeBoardCreditInput(body)
  const admin = getAdminSupabase()

  let query = admin
    .from('itineraries')
    .select('id, name, public_slug, published_at')
    .not('published_at', 'is', null)

  query = itineraryId ? query.eq('id', itineraryId) : query.eq('public_slug', slug)

  const { data: board, error: loadError } = await query.maybeSingle()
  if (loadError || !board) {
    return NextResponse.json({ error: 'Published board not found.' }, { status: 404 })
  }

  const { data: updated, error } = await admin
    .from('itineraries')
    .update({
      claim_enabled: credit.claim_enabled,
      public_credit_label: credit.public_credit_label,
      public_credit_handle: credit.public_credit_handle,
      public_credit_approved: credit.public_credit_approved,
    })
    .eq('id', board.id)
    .select(
      'id, name, public_slug, claim_enabled, public_credit_label, public_credit_handle, public_credit_approved'
    )
    .single()

  if (error || !updated) {
    console.error('[moderation/board-credit] update', error)
    return NextResponse.json({ error: 'Failed to update board credit.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: user.id,
    action: 'moderation.board.credit',
    targetType: 'itinerary',
    targetId: board.id,
    meta: {
      public_slug: updated.public_slug,
      claim_enabled: updated.claim_enabled,
      public_credit_approved: updated.public_credit_approved,
    },
  })

  return NextResponse.json({ success: true, board: updated })
}
