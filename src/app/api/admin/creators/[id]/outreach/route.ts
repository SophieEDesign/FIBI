import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { creatorPerson } from '@/lib/admin-creators'
import { dbErrorResponse, notFound, outreach, readBody } from '@/lib/admin-crm'
import { UUID_REGEX } from '@/lib/utils'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

async function handle(request: NextRequest, context: RouteContext) {
  const admin = getAdminSupabase()
  const { id } = await context.params
  if (!UUID_REGEX.test(id)) return notFound('Entry not found')
  const { data, error } = await admin.from('admin_creator_tracker').select('id, user_id, email').eq('id', id).maybeSingle()
  if (error) return dbErrorResponse(error, 'admin creator outreach')
  if (!data) return notFound('Entry not found')
  return { admin, person: creatorPerson(data) }
}

export async function GET(request: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  const found = await handle(request, context)
  if (found instanceof NextResponse) return found
  return outreach(found.admin, 'GET', {}, found.person, auth.userId)
}

export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  const found = await handle(request, context)
  if (found instanceof NextResponse) return found
  return outreach(found.admin, 'POST', await readBody(request), found.person, auth.userId)
}
