import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { getUsersForOneOff } from '@/lib/email-automations'
import { resolveCampaignRecipients } from '@/lib/campaign-audience'
import { parseCampaignAudience } from '@/lib/campaign-options'
import type { AutomationConditions } from '@/lib/email-automations'

export const dynamic = 'force-dynamic'

function parseFilters(searchParams: URLSearchParams): AutomationConditions {
  const filters: AutomationConditions = {}
  const confirmed = searchParams.get('confirmed')
  if (confirmed !== null && confirmed !== '') {
    filters.confirmed = confirmed === '1' || confirmed === 'true'
  }
  const placesCountGt = searchParams.get('places_count_gt')
  if (placesCountGt !== null && placesCountGt !== '') {
    const n = parseInt(placesCountGt, 10)
    if (!Number.isNaN(n)) filters.places_count_gt = n
  }
  const placesCountLt = searchParams.get('places_count_lt')
  if (placesCountLt !== null && placesCountLt !== '') {
    const n = parseInt(placesCountLt, 10)
    if (!Number.isNaN(n)) filters.places_count_lt = n
  }
  const itinerariesCountGt = searchParams.get('itineraries_count_gt')
  if (itinerariesCountGt !== null && itinerariesCountGt !== '') {
    const n = parseInt(itinerariesCountGt, 10)
    if (!Number.isNaN(n)) filters.itineraries_count_gt = n
  }
  const lastLoginDaysGt = searchParams.get('last_login_days_gt')
  if (lastLoginDaysGt !== null && lastLoginDaysGt !== '') {
    const n = parseInt(lastLoginDaysGt, 10)
    if (!Number.isNaN(n)) filters.last_login_days_gt = n
  }
  const createdDaysGt = searchParams.get('created_days_gt')
  if (createdDaysGt !== null && createdDaysGt !== '') {
    const n = parseInt(createdDaysGt, 10)
    if (!Number.isNaN(n)) filters.created_days_gt = n
  }
  const createdDaysLt = searchParams.get('created_days_lt')
  if (createdDaysLt !== null && createdDaysLt !== '') {
    const n = parseInt(createdDaysLt, 10)
    if (!Number.isNaN(n)) filters.created_days_lt = n
  }
  const foundingFollowupSent = searchParams.get('founding_followup_sent')
  if (foundingFollowupSent !== null && foundingFollowupSent !== '') {
    filters.founding_followup_sent = foundingFollowupSent === '1' || foundingFollowupSent === 'true'
  }
  return filters
}

/**
 * GET /api/admin/emails/recipients?confirmed=1&places_count_gt=1&...
 * Returns count (and optional sample) of users matching filters. Always restricts to marketing_opt_in.
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth

    const filters = parseFilters(request.nextUrl.searchParams)
    const admin = getAdminSupabase()
    const audienceParam = request.nextUrl.searchParams.get('audience')
    if (audienceParam) {
      try {
        const recipients = await resolveCampaignRecipients(
          admin,
          parseCampaignAudience(audienceParam),
          Object.keys(filters).length ? filters : null
        )
        return NextResponse.json({
          count: recipients.length,
          accounts: recipients.filter((r) => r.kind === 'account').length,
          mailing_list: recipients.filter((r) => r.kind === 'guest').length,
        })
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : 'Could not count recipients' },
          { status: 400 }
        )
      }
    }
    const users = await getUsersForOneOff(admin, Object.keys(filters).length ? filters : null)

    const { count: marketingOptInTotal } = await admin
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('marketing_opt_in', true)

    const sampleSize = 5
    const sample = users.slice(0, sampleSize).map((u) => ({
      email: u.email,
      name: u.full_name,
      email_confirmed_at: u.email_confirmed_at ?? null,
      places_count: u.places_count,
      itineraries_count: u.itineraries_count,
    }))

    return NextResponse.json({
      count: users.length,
      sample,
      marketing_opt_in_total: marketingOptInTotal ?? 0,
    })
  } catch (e) {
    console.error('recipients', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
