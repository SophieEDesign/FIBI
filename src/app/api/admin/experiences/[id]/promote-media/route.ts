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

/**
 * Promote an experience_media_candidates row into experience_media.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id: experienceId } = await params
  const body = await request.json().catch(() => ({}))
  const candidateId = nullableText(body.candidate_id)
  const licenseType = nullableText(body.license_type)

  if (!candidateId) {
    return NextResponse.json({ error: 'candidate_id is required.' }, { status: 400 })
  }
  if (!licenseType || !VALID_LICENSES.has(licenseType)) {
    return NextResponse.json({ error: 'A valid licence type is required.' }, { status: 400 })
  }

  const admin = getAdminSupabase()

  const { data: candidate } = await admin
    .from('experience_media_candidates')
    .select('*')
    .eq('id', candidateId)
    .eq('experience_id', experienceId)
    .maybeSingle()

  if (!candidate) {
    return NextResponse.json({ error: 'Candidate not found.' }, { status: 404 })
  }

  const imageUrl = nullableText(body.image_url) || nullableText(candidate.image_url)
  if (!imageUrl) {
    return NextResponse.json(
      { error: 'Add an image URL on the candidate before promoting.' },
      { status: 400 }
    )
  }
  if (isUnlicensedSocialCdnUrl(imageUrl)) {
    return NextResponse.json(
      { error: 'Social media CDN thumbnails cannot be used in the public directory.' },
      { status: 400 }
    )
  }

  const { data: media, error: mediaErr } = await admin
    .from('experience_media')
    .insert({
      experience_id: experienceId,
      display_order: typeof body.display_order === 'number' ? body.display_order : 0,
      image_url: imageUrl,
      alt_text: nullableText(body.alt_text) || nullableText(candidate.image_alt_text),
      photographer_name:
        nullableText(body.photographer_name) || nullableText(candidate.photographer_name),
      source_name: nullableText(body.source_name),
      source_url: nullableText(body.source_url) || nullableText(candidate.license_url),
      license_type: licenseType,
      license_url: nullableText(body.license_url) || nullableText(candidate.license_url),
      attribution_text: nullableText(body.attribution_text),
    })
    .select('*')
    .single()

  if (mediaErr || !media) {
    return NextResponse.json({ error: 'Failed to promote media.' }, { status: 500 })
  }

  await admin
    .from('experience_media_candidates')
    .update({
      media_status: 'promoted',
      image_url: imageUrl,
      license_type: licenseType,
      license_url: nullableText(body.license_url) || candidate.license_url,
    })
    .eq('id', candidateId)

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.media_promote',
    targetType: 'experience_media',
    targetId: media.id,
    meta: { experience_id: experienceId, candidate_id: candidateId, license_type: licenseType },
  })

  return NextResponse.json({ media, candidate_id: candidateId }, { status: 201 })
}
