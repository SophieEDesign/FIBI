import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { isUnlicensedSocialCdnUrl } from '@/lib/experiences/normalize-url'

export const dynamic = 'force-dynamic'

const VALID_LICENSES = new Set([
  'fibi_owned',
  'public_domain',
  'cc0',
  'cc_by',
  'cc_by_sa',
  'editorial_permission',
  'official_press',
])

function nullableText(val: unknown): string | null {
  return typeof val === 'string' && val.trim() ? val.trim() : null
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id: experienceId } = await params
  const body = await request.json().catch(() => ({}))
  const imageUrl = nullableText(body.image_url)
  const licenseType = nullableText(body.license_type)

  if (!imageUrl) {
    return NextResponse.json({ error: 'Image URL is required.' }, { status: 400 })
  }
  if (isUnlicensedSocialCdnUrl(imageUrl)) {
    return NextResponse.json(
      { error: 'Social media CDN thumbnails cannot be used in the public directory. Use a licensed image.' },
      { status: 400 }
    )
  }
  if (!licenseType || !VALID_LICENSES.has(licenseType)) {
    return NextResponse.json({ error: 'A valid licence type is required.' }, { status: 400 })
  }

  const admin = getAdminSupabase()
  const { data, error } = await admin
    .from('experience_media')
    .insert({
      experience_id: experienceId,
      display_order: typeof body.display_order === 'number' ? body.display_order : 0,
      image_url: imageUrl,
      alt_text: nullableText(body.alt_text),
      photographer_name: nullableText(body.photographer_name),
      source_name: nullableText(body.source_name),
      source_url: nullableText(body.source_url),
      license_type: licenseType,
      license_url: nullableText(body.license_url),
      attribution_text: nullableText(body.attribution_text),
      altered_note: nullableText(body.altered_note),
    })
    .select('*')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Failed to add media.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.media_add',
    targetType: 'experience_media',
    targetId: data.id,
    meta: { experience_id: experienceId, license_type: licenseType },
  })

  return NextResponse.json({ media: data }, { status: 201 })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id: experienceId } = await params
  const mediaId = request.nextUrl.searchParams.get('mediaId')
  if (!mediaId) {
    return NextResponse.json({ error: 'mediaId is required.' }, { status: 400 })
  }

  const admin = getAdminSupabase()
  const { error } = await admin
    .from('experience_media')
    .delete()
    .eq('id', mediaId)
    .eq('experience_id', experienceId)

  if (error) {
    return NextResponse.json({ error: 'Failed to remove media.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.media_delete',
    targetType: 'experience_media',
    targetId: mediaId,
    meta: { experience_id: experienceId },
  })

  return NextResponse.json({ deleted: true })
}
