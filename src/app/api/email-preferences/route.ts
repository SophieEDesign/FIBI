import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { getAdminSupabase } from '@/lib/admin'
import {
  applyMarketingOptIn,
  applyMarketingUnsubscribe,
  isEmailOptedOut,
  type OptInSource,
} from '@/lib/marketing-unsubscribe'
import { getRepermissionBannerEnabled } from '@/lib/site-settings'

export const dynamic = 'force-dynamic'

/** People can describe their own opt-in; admin_recorded is only for admins. */
function sourceFromBody(value: unknown): OptInSource {
  return value === 'prompt' || value === 'signup' ? value : 'preferences'
}

async function needsRepermission(
  admin: ReturnType<typeof getAdminSupabase>,
  userId: string,
  email: string | undefined
): Promise<boolean> {
  if (!email || !(await getRepermissionBannerEnabled())) return false
  const { data, error } = await admin
    .from('profiles')
    .select('marketing_opt_in, marketing_opt_in_at')
    .eq('id', userId)
    .maybeSingle()
  if (error || data?.marketing_opt_in !== true || data.marketing_opt_in_at) return false
  return !(await isEmailOptedOut(email))
}

/**
 * GET /api/email-preferences — current marketing_opt_in for the signed-in user.
 */
export async function GET(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth
  const { user } = auth

  const admin = getAdminSupabase()
  const { data, error } = await admin
    .from('profiles')
    .select('marketing_opt_in')
    .eq('id', user.id)
    .maybeSingle()

  if (error) {
    console.error('email-preferences GET', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }

  const marketingOptIn = data?.marketing_opt_in ?? false
  return NextResponse.json({
    marketing_opt_in: marketingOptIn,
    repermission_needed: marketingOptIn ? await needsRepermission(admin, user.id, user.email) : false,
  })
}

/**
 * PATCH /api/email-preferences — body { marketing_opt_in: boolean, source?: 'signup' | 'prompt' | 'preferences' }
 */
export async function PATCH(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth
  const { user } = auth

  let body: { marketing_opt_in?: unknown; source?: unknown; repermission?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  if (typeof body.marketing_opt_in !== 'boolean') {
    return NextResponse.json({ error: 'marketing_opt_in must be a boolean' }, { status: 400 })
  }

  if (body.marketing_opt_in === false) {
    const result = await applyMarketingUnsubscribe(user.id, 'preferences')
    if (!result.ok) {
      return NextResponse.json({ error: 'That didn\'t work. Try again.' }, { status: 500 })
    }
    return NextResponse.json({ marketing_opt_in: false })
  }

  // A stale banner must not undo an opt-out made somewhere else.
  if (body.repermission === true && !(await needsRepermission(getAdminSupabase(), user.id, user.email))) {
    return NextResponse.json({ error: 'Your email settings have changed.' }, { status: 409 })
  }

  const result = await applyMarketingOptIn(user.id, sourceFromBody(body.source))
  if (!result.ok) {
    return NextResponse.json({ error: 'That didn\'t work. Try again.' }, { status: 500 })
  }

  return NextResponse.json({ marketing_opt_in: true })
}
