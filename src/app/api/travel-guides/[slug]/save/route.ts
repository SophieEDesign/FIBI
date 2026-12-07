import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import {
  defaultBoardNameFromGuide,
  guidePlaceToSavedItemFields,
} from '@/lib/travel-guides'
import { persistAndUpdateItemThumbnail } from '@/lib/persist-thumbnail'
import type { TravelGuide, TravelGuidePlace } from '@/types/database'

export const dynamic = 'force-dynamic'

/**
 * Copy all places from a published Travel Guide into a new private Travel Board.
 * POST /api/travel-guides/[slug]/save
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params
    if (!slug) {
      return NextResponse.json({ error: 'Invalid slug' }, { status: 400 })
    }

    const auth = await requireUser(request)
    if (auth instanceof NextResponse) return auth
    const { user, supabase } = auth
    if (isAnonymousUser(user)) {
      return NextResponse.json(
        { error: 'Create an account to save this guide as a Travel Board.' },
        { status: 403 }
      )
    }

    const anon = await createClient()
    const { data: guide, error: guideError } = await anon
      .from('travel_guides')
      .select('*')
      .eq('slug', slug)
      .eq('status', 'published')
      .maybeSingle()

    if (guideError || !guide) {
      return NextResponse.json({ error: 'Travel guide not found' }, { status: 404 })
    }

    const typedGuide = guide as TravelGuide

    const { data: places, error: placesError } = await anon
      .from('travel_guide_places')
      .select('*')
      .eq('guide_id', typedGuide.id)
      .order('display_order', { ascending: true })

    if (placesError) {
      console.error('Guide places error:', placesError)
      return NextResponse.json({ error: 'Failed to load places' }, { status: 500 })
    }

    const guidePlaces = (places || []) as TravelGuidePlace[]

    const { data: newItinerary, error: insertItineraryError } = await supabase
      .from('itineraries')
      .insert({
        user_id: user.id,
        name: defaultBoardNameFromGuide(typedGuide),
        notes: typedGuide.excerpt ?? null,
        cover_image_url: typedGuide.cover_image_url ?? null,
      })
      .select('id, name')
      .single()

    if (insertItineraryError || !newItinerary) {
      console.error('Error creating itinerary from guide:', insertItineraryError)
      return NextResponse.json({ error: 'Failed to create Travel Board' }, { status: 500 })
    }

    if (guidePlaces.length > 0) {
      const baseRows = guidePlaces.map((place, index) => {
        const fields = guidePlaceToSavedItemFields(place)
        return {
          user_id: user!.id,
          itinerary_id: newItinerary.id,
          ...fields,
          trip_position: index,
        }
      })

      const withCanonicalRows = guidePlaces.map((place, index) => ({
        ...baseRows[index],
        experience_id: place.experience_id ?? null,
        experience_match_status: place.experience_id ? ('linked' as const) : null,
      }))

      let itemsRes = await supabase
        .from('saved_items')
        .insert(withCanonicalRows)
        .select('id, thumbnail_url')

      if (
        itemsRes.error &&
        (itemsRes.error.code === '42703' ||
          /column .*experience_id.* does not exist|schema cache/i.test(itemsRes.error.message))
      ) {
        itemsRes = await supabase
          .from('saved_items')
          .insert(baseRows)
          .select('id, thumbnail_url')
      }

      const { data: insertedItems, error: insertItemsError } = itemsRes

      if (insertItemsError) {
        console.error('Error copying guide places:', insertItemsError)
        return NextResponse.json({ error: 'Failed to copy places' }, { status: 500 })
      }

      if (insertedItems?.length) {
        void Promise.all(
          insertedItems
            .filter((row) => row.thumbnail_url)
            .map((row) =>
              persistAndUpdateItemThumbnail(supabase, {
                userId: user!.id,
                itemId: row.id,
                imageUrl: row.thumbnail_url as string,
              })
            )
        )
      }
    }

    try {
      const { getAdminSupabase } = await import('@/lib/admin')
      await getAdminSupabase().from('travel_guide_saves').insert({
        guide_id: typedGuide.id,
        user_id: user.id,
      })
    } catch (e) {
      console.error('guide save attribution', e)
    }

    return NextResponse.json({
      success: true,
      itinerary_id: newItinerary.id,
      name: newItinerary.name,
    })
  } catch (error: unknown) {
    console.error('Save guide error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
