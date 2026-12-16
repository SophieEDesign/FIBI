import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase } from '@/lib/admin'
import { occurrenceShouldExpire } from '@/lib/events/ingest'

export const dynamic = 'force-dynamic'

function authorizeCron(request: NextRequest): boolean {
  const auth = request.headers.get('authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  const key = process.env.CRON_KEY || process.env.CRON_SECRET || ''
  return Boolean(key && token && token === key)
}

/**
 * GET /api/cron/expire-occurrences
 * Marks scheduled occurrences as past when their end date has elapsed.
 */
export async function GET(request: NextRequest) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const admin = getAdminSupabase()
  const today = new Date().toISOString().slice(0, 10)

  const { data, error } = await admin
    .from('experience_occurrences')
    .select('id, start_date, end_date, status')
    .in('status', ['scheduled', 'postponed', 'sold_out'])
    .limit(2000)

  if (error) {
    return NextResponse.json({ error: 'Failed to load occurrences.' }, { status: 500 })
  }

  const toExpire = (data || []).filter((row) => occurrenceShouldExpire(row, today))
  let updated = 0
  for (const row of toExpire) {
    const { error: upErr } = await admin
      .from('experience_occurrences')
      .update({ status: 'past' })
      .eq('id', row.id)
    if (!upErr) updated += 1
  }

  return NextResponse.json({
    checked: data?.length ?? 0,
    expired: updated,
    today,
  })
}
