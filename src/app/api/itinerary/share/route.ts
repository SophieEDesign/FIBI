import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { ensureShareLink } from '@/lib/itinerary-share-link'
import { isValidEmail, normaliseEmail } from '@/lib/email-validation'
import { ALREADY_INVITED, inviteCollaborator } from '@/lib/collaborator-invite'
import { isAnonymousUser } from '@/lib/anonymous-auth'

export const dynamic = 'force-dynamic'

/**
 * Generate a secure, non-guessable share token for an itinerary
 * POST /api/itinerary/share
 * Body: { itinerary_id: string }
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser(request)
    if (auth instanceof NextResponse) return auth
    const { user, supabase } = auth

    if (isAnonymousUser(user)) {
      return NextResponse.json(
        { error: 'Create an account to share a trip.' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const itinerary_id = body?.itinerary_id
    const share_type = body?.share_type === 'collaborate' ? 'collaborate' : 'copy'
    const invite_email = typeof body?.invite_email === 'string' ? normaliseEmail(body.invite_email) || null : null

    if (!itinerary_id || typeof itinerary_id !== 'string') {
      return NextResponse.json({ error: 'itinerary_id is required' }, { status: 400 })
    }
    if (invite_email && !isValidEmail(invite_email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })
    }

    // First, let's check what itineraries the user has access to (for debugging)
    const { data: allItineraries, error: listError } = await supabase
      .from('itineraries')
      .select('id, user_id, name')
      .eq('user_id', user.id)
    
    console.log('Share API - User itineraries:', {
      count: allItineraries?.length || 0,
      itineraryIds: allItineraries?.map(i => i.id) || [],
      listError: listError?.message,
    })

    // Verify the itinerary exists and belongs to the user
    const { data: itinerary, error: itineraryError } = await supabase
      .from('itineraries')
      .select('id, user_id')
      .eq('id', itinerary_id)
      .eq('user_id', user.id)
      .single()

    console.log('Share API - Itinerary lookup:', {
      itineraryId: itinerary_id,
      userId: user.id,
      found: !!itinerary,
      error: itineraryError?.message,
      errorCode: itineraryError?.code,
      errorDetails: itineraryError,
    })

    if (itineraryError || !itinerary) {
      console.error('Share API - Itinerary not found:', {
        itineraryId: itinerary_id,
        userId: user.id,
        error: itineraryError,
        availableItineraries: allItineraries?.map(i => ({ id: i.id, name: i.name })) || [],
      })
      return NextResponse.json({ 
        error: 'Itinerary not found',
        details: itineraryError?.message || 'Itinerary does not exist or you do not have access to it'
      }, { status: 404 })
    }

    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ||
      request.headers.get('origin') ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')

    const link = await ensureShareLink(supabase, itinerary_id, share_type)
    if (!link) {
      return NextResponse.json({ error: 'Failed to create share token' }, { status: 500 })
    }

    // If collaborate and invite_email provided, create collaborator invite
    if (share_type === 'collaborate' && invite_email) {
      const result = await inviteCollaborator(supabase, {
        itineraryId: itinerary_id,
        email: invite_email,
        owner: { id: user.id, email: user.email },
      })
      if (result === 'already_invited') {
        return NextResponse.json({ error: ALREADY_INVITED, code: 'already_invited' }, { status: 409 })
      }
    }

    const share_url = `${baseUrl}/share/itinerary/${link.token}`

    return NextResponse.json({
      share_token: link.token,
      share_url,
      share_type,
    })
  } catch (error: any) {
    console.error('Error generating share token:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

