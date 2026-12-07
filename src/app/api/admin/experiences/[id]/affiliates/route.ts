import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { isUrlSafeForFetch } from '@/lib/ssrf'

export const dynamic = 'force-dynamic'

function nullableText(val: unknown): string | null {
  return typeof val === 'string' && val.trim() ? val.trim() : null
}

async function syncAffiliateFlag(admin: ReturnType<typeof getAdminSupabase>, experienceId: string) {
  const { count } = await admin
    .from('experience_affiliate_links')
    .select('id', { count: 'exact', head: true })
    .eq('experience_id', experienceId)
    .eq('is_active', true)

  await admin
    .from('experiences')
    .update({ has_affiliate_link: (count ?? 0) > 0 })
    .eq('id', experienceId)
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id: experienceId } = await params
  const body = await request.json().catch(() => ({}))
  const partnerName = nullableText(body.partner_name)
  const destinationUrl = nullableText(body.destination_url)

  if (!partnerName || !destinationUrl || !isUrlSafeForFetch(destinationUrl)) {
    return NextResponse.json(
      { error: 'Partner name and a valid public destination URL are required.' },
      { status: 400 }
    )
  }

  const admin = getAdminSupabase()
  const { data, error } = await admin
    .from('experience_affiliate_links')
    .insert({
      experience_id: experienceId,
      occurrence_id: nullableText(body.occurrence_id),
      partner_name: partnerName,
      destination_url: destinationUrl,
      tracking_param_template: nullableText(body.tracking_param_template),
      disclosure_text: nullableText(body.disclosure_text),
      is_active: body.is_active !== false,
      created_by: auth.userId,
    })
    .select('*')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Failed to add partner link.' }, { status: 500 })
  }

  await syncAffiliateFlag(admin, experienceId)

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.affiliate_create',
    targetType: 'experience_affiliate_link',
    targetId: data.id,
    meta: { experience_id: experienceId, partner_name: partnerName },
  })

  return NextResponse.json({ affiliate_link: data }, { status: 201 })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id: experienceId } = await params
  const body = await request.json().catch(() => ({}))
  const linkId = nullableText(body.link_id)
  if (!linkId) {
    return NextResponse.json({ error: 'link_id is required.' }, { status: 400 })
  }

  const admin = getAdminSupabase()
  const patch: Record<string, unknown> = {}
  if ('is_active' in body) patch.is_active = Boolean(body.is_active)
  if ('partner_name' in body && nullableText(body.partner_name)) {
    patch.partner_name = nullableText(body.partner_name)
  }
  if ('destination_url' in body) {
    const dest = nullableText(body.destination_url)
    if (!dest || !isUrlSafeForFetch(dest)) {
      return NextResponse.json({ error: 'Valid destination URL required.' }, { status: 400 })
    }
    patch.destination_url = dest
  }
  if ('tracking_param_template' in body) {
    patch.tracking_param_template = nullableText(body.tracking_param_template)
  }
  if ('disclosure_text' in body) {
    patch.disclosure_text = nullableText(body.disclosure_text)
  }

  const { data, error } = await admin
    .from('experience_affiliate_links')
    .update(patch)
    .eq('id', linkId)
    .eq('experience_id', experienceId)
    .select('*')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Failed to update partner link.' }, { status: 500 })
  }

  await syncAffiliateFlag(admin, experienceId)

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.affiliate_update',
    targetType: 'experience_affiliate_link',
    targetId: linkId,
    meta: { experience_id: experienceId },
  })

  return NextResponse.json({ affiliate_link: data })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id: experienceId } = await params
  const linkId = request.nextUrl.searchParams.get('linkId')
  if (!linkId) {
    return NextResponse.json({ error: 'linkId is required.' }, { status: 400 })
  }

  const admin = getAdminSupabase()
  const { error } = await admin
    .from('experience_affiliate_links')
    .delete()
    .eq('id', linkId)
    .eq('experience_id', experienceId)

  if (error) {
    return NextResponse.json({ error: 'Failed to remove partner link.' }, { status: 500 })
  }

  await syncAffiliateFlag(admin, experienceId)

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.affiliate_delete',
    targetType: 'experience_affiliate_link',
    targetId: linkId,
    meta: { experience_id: experienceId },
  })

  return NextResponse.json({ deleted: true })
}
