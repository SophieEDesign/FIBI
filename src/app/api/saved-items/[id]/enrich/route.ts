import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { enrichSavedItem, type SavedItemEnrichMode } from '@/lib/saved-items/enrich'
import { UUID_REGEX } from '@/lib/utils'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * POST /api/saved-items/[id]/enrich
 * Background / on-demand enrich for a private save.
 * mode: "full" (default) fills empty fields; "price" looks up a confirmable ticket price.
 * Never auto-writes prices into cost scenarios.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth

  const { id } = await params
  if (!id || !UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid place.' }, { status: 400 })
  }

  const body = await request.json().catch(() => ({}))
  const mode: SavedItemEnrichMode =
    body?.mode === 'price' || body?.includePrice === true ? 'price' : 'full'

  const result = await enrichSavedItem({
    supabase: auth.supabase,
    itemId: id,
    userId: auth.userId,
    origin: request.nextUrl.origin,
    cookie: request.headers.get('cookie') || '',
    mode,
  })

  if (!result.ok) {
    return NextResponse.json(
      { error: result.message || "That didn't work. Try again.", ...result },
      { status: result.message === 'Place not found.' ? 404 : 400 }
    )
  }

  return NextResponse.json(result)
}
