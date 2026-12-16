import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

/**
 * Join an itinerary as a collaborator (authenticated user)
 * POST /api/itinerary/share/[token]/join-collaborator
 * Returns { success, itinerary_id, redirect_url }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params
    if (!token || typeof token !== 'string') {
      return NextResponse.json({ error: 'Invalid token' }, { status: 400 })
    }

    const auth = await requireUser(request)
    if (auth instanceof NextResponse) return auth
    const { supabase } = auth

    const { data: rows, error: joinError } = await supabase.rpc(
      'join_itinerary_via_share_token',
      { share_token_param: token }
    )

    if (joinError) {
      const message = joinError.message || ''
      if (message.includes('Not a collaboration link')) {
        return NextResponse.json(
          { error: 'This share is not a collaboration link' },
          { status: 400 }
        )
      }
      if (message.includes('Not authenticated')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
      console.error('Join collaborator RPC error:', joinError)
      return NextResponse.json({ error: 'Failed to join' }, { status: 500 })
    }

    const result = Array.isArray(rows) ? rows[0] : rows
    if (!result?.itinerary_id) {
      return NextResponse.json({ error: 'Share not found or revoked' }, { status: 404 })
    }

    const baseUrl =
      process.env.NEXT_PUBLIC_SITE_URL ||
      request.headers.get('origin') ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')
    const redirect_url = `${baseUrl}/app/calendar?itinerary_id=${result.itinerary_id}`

    return NextResponse.json({
      success: true,
      itinerary_id: result.itinerary_id,
      already_joined: result.already_joined === true,
      redirect_url,
    })
  } catch (error: unknown) {
    console.error('Join collaborator error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
