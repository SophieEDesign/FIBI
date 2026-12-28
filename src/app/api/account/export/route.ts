import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { rateLimit } from '@/lib/rate-limit'
import { csvResponse } from '@/lib/csv'
import { accountError, accountExportCsv, buildAccountExport, isSameOrigin, loadOwnedRows } from '@/lib/account-data'
import type { Itinerary, SavedItem } from '@/types/database'

export const dynamic = 'force-dynamic'

/** GET /api/account/export?format=csv|json — the signed-in user's own places and plans. */
export async function GET(request: NextRequest) {
  if (!isSameOrigin(request)) return accountError("That didn't work. Try again from your profile.", 403)

  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return accountError('Sign in to export your saved places.', 401)
  const { user, supabase } = auth
  if (isAnonymousUser(user)) return accountError('Create an account to export your saved places.', 403)

  const format = request.nextUrl.searchParams.get('format') ?? 'json'
  if (format !== 'csv' && format !== 'json') return accountError('Choose CSV or JSON.', 400)

  const limit = rateLimit(`account-export:${user.id}`, { limit: 10, windowMs: 10 * 60_000 })
  if (!limit.ok) {
    return accountError("You've exported a few times already. Try again in a little while.", 429, {
      'Retry-After': String(limit.retryAfterSec),
    })
  }

  try {
    const [items, plans] = await Promise.all([
      loadOwnedRows<SavedItem>((from, to) =>
        supabase
          .from('saved_items')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, to)
      ),
      loadOwnedRows<Itinerary>((from, to) =>
        supabase.from('itineraries').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).order('id').range(from, to)
      ),
    ])
    const data = buildAccountExport(user.id, items, plans)
    if (format === 'csv') return csvResponse('fibi-saved-places', accountExportCsv(data))
    const date = data.exported_at.slice(0, 10)
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="fibi-saved-places-${date}.json"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    console.error('account/export', error)
    return accountError("We couldn't export your saved places. Try again.", 500)
  }
}
