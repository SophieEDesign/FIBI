import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { sanitizeBoardCreditInput } from '@/lib/board-claim'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/moderation/claims/[id] — approve or decline a board claim.
 * Approving may set public credit. It does not transfer board ownership.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  const { user } = auth
  const { id } = await params

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const status = typeof body.status === 'string' ? body.status : ''
  if (status !== 'approved' && status !== 'declined') {
    return NextResponse.json({ error: 'Choose approved or declined.' }, { status: 400 })
  }

  const admin = getAdminSupabase()
  const { data: claim, error: claimError } = await admin
    .from('board_claim_requests')
    .select('id, itinerary_id, status')
    .eq('id', id)
    .maybeSingle()

  if (claimError || !claim) {
    return NextResponse.json({ error: 'Claim not found.' }, { status: 404 })
  }

  const nowIso = new Date().toISOString()
  const { error: updateClaimError } = await admin
    .from('board_claim_requests')
    .update({
      status,
      reviewed_at: nowIso,
      reviewed_by: user.id,
    })
    .eq('id', id)

  if (updateClaimError) {
    console.error('[moderation/claims] update', updateClaimError)
    return NextResponse.json({ error: 'Failed to update claim.' }, { status: 500 })
  }

  if (status === 'approved') {
    const credit = sanitizeBoardCreditInput(body)
    if (credit.public_credit_label) {
      const { error: creditError } = await admin
        .from('itineraries')
        .update({
          public_credit_label: credit.public_credit_label,
          public_credit_handle: credit.public_credit_handle,
          public_credit_approved: true,
        })
        .eq('id', claim.itinerary_id)

      if (creditError) {
        console.error('[moderation/claims] credit', creditError)
        return NextResponse.json({ error: 'Claim saved, but credit could not be updated.' }, { status: 500 })
      }
    }
  }

  await writeAdminAuditLog(admin, {
    actorId: user.id,
    action: `moderation.claim.${status}`,
    targetType: 'board_claim_request',
    targetId: id,
    meta: {
      itinerary_id: claim.itinerary_id,
      ownership_unchanged: true,
    },
  })

  return NextResponse.json({ success: true })
}
