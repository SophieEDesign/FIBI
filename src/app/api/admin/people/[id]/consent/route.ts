import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { accountPerson, badRequest, dbErrorResponse, notFound, readBody } from '@/lib/admin-crm'
import { isEmailOptedOut } from '@/lib/marketing-unsubscribe'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

/**
 * POST /api/admin/people/[id]/consent — body { note: string }
 * Records how one already opted-in person agreed. Never turns opt-in on or clears suppression.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params
  const body = await readBody(request)
  const note = typeof body.note === 'string' ? body.note.trim() : ''
  if (note.length < 10 || note.length > 2000) {
    return badRequest('Say how and when this person agreed.')
  }

  const admin = getAdminSupabase()
  const person = await accountPerson(admin, id)
  if (!person) return notFound('Person not found')
  if (!person.email) return badRequest('This person has no email address.')

  const { data: profile, error } = await admin
    .from('profiles')
    .select('marketing_opt_in, marketing_opt_in_at')
    .eq('id', id)
    .maybeSingle()
  if (error) return dbErrorResponse(error, 'admin consent')
  if (profile?.marketing_opt_in !== true) return badRequest('This person is not opted in.')
  if (profile.marketing_opt_in_at) return badRequest('Consent is already recorded.')
  if (await isEmailOptedOut(person.email)) return badRequest('This address is suppressed.')

  const now = new Date().toISOString()
  // Without the audit entry there is no proof, so stop if it can't be saved.
  const { error: auditError } = await admin.from('admin_audit_logs').insert({
    actor_id: auth.userId,
    action: 'marketing.consent_recorded',
    target_type: 'user',
    target_id: id,
    meta: { note, email: person.email, recorded_at: now },
  })
  if (auditError) return dbErrorResponse(auditError, 'admin consent audit')

  const { data: updated, error: updateError } = await admin
    .from('profiles')
    .update({ marketing_opt_in_at: now, marketing_opt_in_source: 'admin_recorded' })
    .eq('id', id)
    .eq('marketing_opt_in', true)
    .is('marketing_opt_in_at', null)
    .select('marketing_opt_in_at, marketing_opt_in_source')
  if (updateError) return dbErrorResponse(updateError, 'admin consent')
  if (!updated?.length) return badRequest("This person's email settings changed. Try again.")
  return NextResponse.json({ success: true, ...updated[0] })
}
