import { NextRequest, NextResponse } from 'next/server'
import { isCronAuthorized } from '@/lib/run-email-automations'
import { syncEmailStatuses } from '@/lib/email-status-sync'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/**
 * GET /api/cron/email-status
 * Records deliveries, opens, clicks, bounces and complaints from Resend.
 * Runs before the sending jobs so bounced and complaining addresses are skipped.
 */
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await syncEmailStatuses()
    console.log('[cron/email-status]', result)
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    console.error('[cron/email-status]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
