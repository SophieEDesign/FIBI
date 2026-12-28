import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { loadPeoplePage, parsePeopleFilters } from '@/lib/admin-people-query'
import { loadAllAdminPeople, metricsFromPeople } from '@/lib/admin-users-data'

export const dynamic = 'force-dynamic'

/**
 * GET /api/admin/users?limit=&offset=&q=&state=&marketing_opt_in=&view=&tag=&include_views=1
 * Paginated people list. Funnel/insights included when include_metrics=1 (legacy).
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth

    const adminClient = getAdminSupabase()
    const { searchParams } = request.nextUrl
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') ?? '50', 10) || 50))
    const offset = Math.max(0, parseInt(searchParams.get('offset') ?? '0', 10) || 0)
    const includeMetrics = searchParams.get('include_metrics') === '1'
    const includeViews = searchParams.get('include_views') === '1'

    const page = await loadPeoplePage(adminClient, parsePeopleFilters(searchParams), limit, offset, includeViews)

    const payload: Record<string, unknown> = {
      users: page.users,
      total: page.total,
      limit,
      offset,
      schema_ready: page.schemaReady,
    }
    if (includeViews && page.summary) {
      payload.view_counts = page.summary.counts
      payload.tags = page.summary.tags
    }

    if (includeMetrics) {
      const all = await loadAllAdminPeople(adminClient)
      const { funnel, insights, metrics } = metricsFromPeople(all)
      payload.funnel = funnel
      payload.insights = insights
      payload.metrics = metrics
    }

    return NextResponse.json(payload)
  } catch (error) {
    console.error('Error in admin users API:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
