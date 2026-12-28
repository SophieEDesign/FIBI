import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'

export const dynamic = 'force-dynamic'

/**
 * GET /api/admin/emails/mailing-list — list guest mailing list subscribers.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const admin = getAdminSupabase()
  const status = request.nextUrl.searchParams.get('status') || 'subscribed'
  const limitRaw = parseInt(request.nextUrl.searchParams.get('limit') || '100', 10)
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 500) : 100

  let query = admin
    .from('mailing_list_subscribers')
    .select('id, email, source, status, subscribed_at, unsubscribed_at, created_at', {
      count: 'exact',
    })
    .order('subscribed_at', { ascending: false })
    .limit(limit)

  if (status === 'subscribed' || status === 'unsubscribed' || status === 'pending') {
    query = query.eq('status', status)
  }

  const { data, error, count } = await query
  if (error) {
    console.error('[admin/mailing-list]', error)
    return NextResponse.json({ error: 'Could not load mailing list.' }, { status: 500 })
  }

  const { count: subscribedTotal } = await admin
    .from('mailing_list_subscribers')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'subscribed')

  const { count: unsubscribedTotal } = await admin
    .from('mailing_list_subscribers')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'unsubscribed')

  const { count: pendingTotal } = await admin
    .from('mailing_list_subscribers')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'pending')

  return NextResponse.json({
    subscribers: data ?? [],
    count: count ?? 0,
    totals: {
      subscribed: subscribedTotal ?? 0,
      unsubscribed: unsubscribedTotal ?? 0,
      pending: pendingTotal ?? 0,
    },
  })
}
