import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { isAnonymousUser } from '@/lib/anonymous-auth'

export const dynamic = 'force-dynamic'

/**
 * PATCH /api/itinerary/[id]/share-costs
 * Owner-only: toggle whether shared links show trip cost totals.
 * Body: { share_costs_visible: boolean }
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser(request)
    if (auth instanceof NextResponse) return auth
    const { user, supabase } = auth

    if (isAnonymousUser(user)) {
      return NextResponse.json({ error: 'Create an account to change share settings.' }, { status: 403 })
    }

    const { id } = await params
    if (!id) {
      return NextResponse.json({ error: 'Missing itinerary id' }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    if (typeof body?.share_costs_visible !== 'boolean') {
      return NextResponse.json({ error: 'share_costs_visible must be a boolean' }, { status: 400 })
    }

    const { data, error } = await supabase
      .from('itineraries')
      .update({ share_costs_visible: body.share_costs_visible })
      .eq('id', id)
      .eq('user_id', user.id)
      .select('id, share_costs_visible')
      .maybeSingle()

    if (error) {
      console.error('[share-costs] update failed', error)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
    if (!data) {
      return NextResponse.json({ error: 'Itinerary not found' }, { status: 404 })
    }

    return NextResponse.json({
      id: data.id,
      share_costs_visible: data.share_costs_visible === true,
    })
  } catch (err) {
    console.error('[share-costs]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
