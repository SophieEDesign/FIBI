import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { slugify } from '@/lib/slugify'

export const dynamic = 'force-dynamic'

function getBaseUrl(request: NextRequest): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
  }
  const origin = request.headers.get('origin') || request.nextUrl.origin
  return origin.replace(/\/$/, '')
}

/**
 * POST /api/itinerary/[id]/publish — make travel board shareable by link (unlisted by default)
 * PATCH /api/itinerary/[id]/publish — update public_description or opt in/out of public collections review
 * DELETE /api/itinerary/[id]/publish — make private again
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const auth = await requireUser(request)
    if (auth instanceof NextResponse) return auth
    const { user, supabase } = auth
    if (isAnonymousUser(user)) {
      return NextResponse.json(
        { error: 'Create an account to share a travel board.' },
        { status: 403 }
      )
    }

    const { data: itinerary, error: fetchError } = await supabase
      .from('itineraries')
      .select('id, name, user_id, public_slug, published_at')
      .eq('id', id)
      .single()

    if (fetchError || !itinerary) {
      return NextResponse.json({ error: 'Board not found' }, { status: 404 })
    }
    if (itinerary.user_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    let slug = itinerary.public_slug as string | null
    if (!slug) {
      const base = slugify(itinerary.name || 'trip')
      slug = `${base}-${id.slice(0, 8)}`

      const { data: clash } = await supabase
        .from('itineraries')
        .select('id')
        .eq('public_slug', slug)
        .maybeSingle()
      if (clash && clash.id !== id) {
        slug = `${base}-${id.replace(/-/g, '').slice(0, 10)}`
      }
    }

    const { data: updated, error: updateError } = await supabase
      .from('itineraries')
      .update({
        published_at: itinerary.published_at || new Date().toISOString(),
        public_slug: slug,
      })
      .eq('id', id)
      .select('id, name, public_slug, published_at')
      .single()

    if (updateError || !updated) {
      console.error('Publish error:', updateError)
      return NextResponse.json({ error: 'Failed to share board' }, { status: 500 })
    }

    const baseUrl = getBaseUrl(request)
    return NextResponse.json({
      success: true,
      public_slug: updated.public_slug,
      published_at: updated.published_at,
      board_url: `${baseUrl}/board/${updated.public_slug}`,
    })
  } catch (err) {
    console.error('Publish error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const auth = await requireUser(request)
    if (auth instanceof NextResponse) return auth
    const { user, supabase } = auth
    if (isAnonymousUser(user)) {
      return NextResponse.json(
        { error: 'Create an account to submit a public collection.' },
        { status: 403 }
      )
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>

    const { data: itinerary, error: fetchError } = await supabase
      .from('itineraries')
      .select('id, user_id, published_at, public_slug')
      .eq('id', id)
      .single()

    if (fetchError || !itinerary) {
      return NextResponse.json({ error: 'Board not found' }, { status: 404 })
    }
    if (itinerary.user_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (!itinerary.published_at || !itinerary.public_slug) {
      return NextResponse.json(
        { error: 'Share this board by link first before submitting to public collections.' },
        { status: 400 }
      )
    }

    const patch: Record<string, unknown> = {}
    if (typeof body.public_description === 'string') {
      patch.public_description = body.public_description.trim().slice(0, 600) || null
    }
    if (body.directory_status === 'pending_review') {
      patch.directory_status = 'pending_review'
      patch.directory_submitted_at = new Date().toISOString()
    } else if (body.directory_status === 'unlisted') {
      patch.directory_status = 'unlisted'
    }

    const { data: updated, error: updateError } = await supabase
      .from('itineraries')
      .update(patch)
      .eq('id', id)
      .select('id, public_description, directory_status, directory_submitted_at')
      .single()

    if (updateError || !updated) {
      console.error('Directory status update error:', updateError)
      return NextResponse.json(
        { error: "Couldn't update public collection settings right now." },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      public_description: updated.public_description ?? null,
      directory_status: updated.directory_status ?? 'unlisted',
      directory_submitted_at: updated.directory_submitted_at ?? null,
    })
  } catch (err) {
    console.error('Publish PATCH error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const auth = await requireUser(request)
    if (auth instanceof NextResponse) return auth
    const { user, supabase } = auth

    const { data: itinerary, error: fetchError } = await supabase
      .from('itineraries')
      .select('id, user_id')
      .eq('id', id)
      .single()

    if (fetchError || !itinerary) {
      return NextResponse.json({ error: 'Board not found' }, { status: 404 })
    }
    if (itinerary.user_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { error: updateError } = await supabase
      .from('itineraries')
      .update({ published_at: null })
      .eq('id', id)

    if (updateError) {
      return NextResponse.json({ error: 'Failed to make board private' }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('Unpublish error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
