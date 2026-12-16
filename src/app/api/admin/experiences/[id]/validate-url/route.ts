import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { normalizeOfficialUrl, isSocialPlatformUrl } from '@/lib/experiences/normalize-url'
import { isUrlSafeForFetch, safeFetchWithRedirects } from '@/lib/ssrf'

export const dynamic = 'force-dynamic'

type CheckStatus = 'ok' | 'unreachable' | 'blocked' | 'invalid'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const { id: experienceId } = await params
  const body = await request.json().catch(() => ({}))
  const admin = getAdminSupabase()

  const { data: exp } = await admin
    .from('experiences')
    .select('id, official_url, normalized_official_url, official_url_override')
    .eq('id', experienceId)
    .maybeSingle()

  if (!exp) {
    return NextResponse.json({ error: 'Experience not found.' }, { status: 404 })
  }

  if (body.override === true) {
    const { data: updated, error } = await admin
      .from('experiences')
      .update({ official_url_override: true })
      .eq('id', experienceId)
      .select('*')
      .single()
    if (error || !updated) {
      return NextResponse.json({ error: 'Failed to save override.' }, { status: 500 })
    }
    await writeAdminAuditLog(admin, {
      actorId: auth.userId,
      action: 'experience.url_override',
      targetType: 'experience',
      targetId: experienceId,
      meta: {},
    })
    return NextResponse.json({ experience: updated, check_status: updated.official_url_check_status })
  }

  const rawUrl =
    (typeof body.url === 'string' && body.url.trim()) ||
    exp.official_url ||
    exp.normalized_official_url ||
    null

  if (!rawUrl) {
    return NextResponse.json({ error: 'No official URL to validate.' }, { status: 400 })
  }

  const normalized = normalizeOfficialUrl(rawUrl)
  if (!normalized) {
    const nowIso = new Date().toISOString()
    const { data: updated } = await admin
      .from('experiences')
      .update({
        official_url_checked_at: nowIso,
        official_url_check_status: 'invalid' satisfies CheckStatus,
        official_url_check_http_status: null,
      })
      .eq('id', experienceId)
      .select('*')
      .single()
    return NextResponse.json({
      experience: updated,
      check_status: 'invalid',
      error: 'That does not look like a usable official URL.',
    })
  }

  if (isSocialPlatformUrl(normalized)) {
    const nowIso = new Date().toISOString()
    const { data: updated } = await admin
      .from('experiences')
      .update({
        official_url: rawUrl,
        normalized_official_url: null,
        official_url_checked_at: nowIso,
        official_url_check_status: 'invalid' satisfies CheckStatus,
        official_url_check_http_status: null,
      })
      .eq('id', experienceId)
      .select('*')
      .single()
    return NextResponse.json({
      experience: updated,
      check_status: 'invalid',
      error: 'Social links are not official URLs. Use the venue or attraction site.',
    })
  }

  if (!isUrlSafeForFetch(normalized)) {
    const nowIso = new Date().toISOString()
    const { data: updated } = await admin
      .from('experiences')
      .update({
        official_url_checked_at: nowIso,
        official_url_check_status: 'blocked' satisfies CheckStatus,
        official_url_check_http_status: null,
      })
      .eq('id', experienceId)
      .select('*')
      .single()
    return NextResponse.json({
      experience: updated,
      check_status: 'blocked',
      error: 'That URL cannot be checked safely.',
    })
  }

  let checkStatus: CheckStatus = 'unreachable'
  let httpStatus: number | null = null

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    try {
      const { response } = await safeFetchWithRedirects(normalized, {
        method: 'HEAD',
        signal: controller.signal,
        headers: { 'User-Agent': 'FIBI-ContentStudio/1.0' },
      })
      httpStatus = response.status
      if (response.status >= 200 && response.status < 400) {
        checkStatus = 'ok'
      } else if (response.status === 405 || response.status === 403) {
        // Some hosts reject HEAD — try a light GET
        const getRes = await safeFetchWithRedirects(normalized, {
          method: 'GET',
          signal: controller.signal,
          headers: {
            'User-Agent': 'FIBI-ContentStudio/1.0',
            Range: 'bytes=0-0',
          },
        })
        httpStatus = getRes.response.status
        if (getRes.response.status >= 200 && getRes.response.status < 400) {
          checkStatus = 'ok'
        }
        try {
          await getRes.response.body?.cancel()
        } catch {
          // ignore
        }
      }
      try {
        await response.body?.cancel()
      } catch {
        // ignore
      }
    } finally {
      clearTimeout(timer)
    }
  } catch {
    checkStatus = 'unreachable'
  }

  const nowIso = new Date().toISOString()
  const { data: updated, error } = await admin
    .from('experiences')
    .update({
      official_url: rawUrl,
      normalized_official_url: normalized,
      official_url_checked_at: nowIso,
      official_url_check_status: checkStatus,
      official_url_check_http_status: httpStatus,
      // Successful re-check clears a previous override need, but keeps override flag
      // only when still failing — operator can clear override manually via body.clear_override
      ...(body.clear_override === true ? { official_url_override: false } : {}),
    })
    .eq('id', experienceId)
    .select('*')
    .single()

  if (error || !updated) {
    return NextResponse.json({ error: 'Failed to save URL check.' }, { status: 500 })
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.validate_url',
    targetType: 'experience',
    targetId: experienceId,
    meta: { check_status: checkStatus, http_status: httpStatus },
  })

  return NextResponse.json({
    experience: updated,
    check_status: checkStatus,
    http_status: httpStatus,
  })
}
