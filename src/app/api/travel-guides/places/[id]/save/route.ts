import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { guidePlaceToSavedItemFields } from '@/lib/travel-guides'
import { persistAndUpdateItemThumbnail } from '@/lib/persist-thumbnail'
import type { TravelGuidePlace } from '@/types/database'
import type { SupabaseClient, User } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

async function requireSignedInUser(request: NextRequest): Promise<
  | { user: User; supabase: SupabaseClient }
  | NextResponse
> {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth
  if (isAnonymousUser(auth.user)) {
    return NextResponse.json(
      { error: 'Create an account to keep this place in FIBI.' },
      { status: 403 }
    )
  }
  return { user: auth.user, supabase: auth.supabase }
}

/**
 * Save one guide place into the user's private saved_items.
 * POST /api/travel-guides/places/[id]/save
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    if (!id) {
      return NextResponse.json({ error: 'Invalid place' }, { status: 400 })
    }

    const auth = await requireSignedInUser(request)
    if (auth instanceof NextResponse) return auth
    const { user, supabase } = auth

    // Public client can only read published guide places (RLS)
    const anon = await createClient()
    const { data: place, error: placeError } = await anon
      .from('travel_guide_places')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (placeError || !place) {
      return NextResponse.json({ error: 'Place not found' }, { status: 404 })
    }

    const guidePlace = place as TravelGuidePlace
    const fields = guidePlaceToSavedItemFields(guidePlace)

    // Dedupe by place_id or source url
    if (fields.place_id) {
      const { data: existing } = await supabase
        .from('saved_items')
        .select('id')
        .eq('user_id', user.id)
        .eq('place_id', fields.place_id)
        .limit(1)
        .maybeSingle()
      if (existing) {
        return NextResponse.json({
          success: true,
          duplicate: true,
          saved_item_id: existing.id,
        })
      }
    }

    const { data: byUrl } = await supabase
      .from('saved_items')
      .select('id')
      .eq('user_id', user.id)
      .eq('url', fields.url)
      .limit(1)
      .maybeSingle()

    if (byUrl) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        saved_item_id: byUrl.id,
      })
    }

    const baseInsert = {
      user_id: user.id,
      ...fields,
      itinerary_id: null,
      trip_position: null,
    }
    const withCanonical = guidePlace.experience_id
      ? {
          ...baseInsert,
          experience_id: guidePlace.experience_id,
          experience_match_status: 'linked' as const,
        }
      : baseInsert

    let insertRes = await supabase
      .from('saved_items')
      .insert(withCanonical)
      .select('id')
      .single()

    if (
      insertRes.error &&
      guidePlace.experience_id &&
      (insertRes.error.code === '42703' ||
        /column .*experience_id.* does not exist|schema cache/i.test(insertRes.error.message))
    ) {
      insertRes = await supabase
        .from('saved_items')
        .insert(baseInsert)
        .select('id')
        .single()
    }

    const { data: inserted, error: insertError } = insertRes

    if (insertError || !inserted) {
      console.error('Save guide place error:', insertError)
      return NextResponse.json({ error: 'Failed to save place' }, { status: 500 })
    }

    // Rehost guide place image so previews stay stable
    if (fields.thumbnail_url) {
      void persistAndUpdateItemThumbnail(supabase, {
        userId: user.id,
        itemId: inserted.id,
        imageUrl: fields.thumbnail_url,
      })
    }

    return NextResponse.json({
      success: true,
      saved_item_id: inserted.id,
    })
  } catch (error: unknown) {
    console.error('Save guide place error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
