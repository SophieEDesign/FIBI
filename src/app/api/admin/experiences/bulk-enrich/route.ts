import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import { mapLegacyCategory } from '@/lib/ai-enrich/types'
import { isExperienceCategory } from '@/lib/discover/types'
import { assessContentReadiness } from '@/lib/experiences/content-readiness'
import { normalizeOfficialUrl } from '@/lib/experiences/normalize-url'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

type EnrichPayload = {
  suggestedTitle?: string | null
  suggestedPlaceName?: string | null
  suggestedCity?: string | null
  suggestedCountry?: string | null
  suggestedCategory?: string | null
  suggestedDescription?: string | null
  suggestedPricePence?: number | null
  suggestedPriceSourceUrl?: string | null
  suggestedPriceNote?: string | null
  suggestedOfficialUrl?: string | null
  suggestedEventStart?: string | null
  suggestedEventEnd?: string | null
  confidence?: Record<string, string>
}

/**
 * POST /api/admin/experiences/bulk-enrich
 * Enrich selected experiences from their official/booking URL.
 * Only fills empty fields (never overwrites editorial description/prices by default).
 *
 * Body: { ids: string[], applyEmptyOnly?: boolean (default true) }
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const body = await request.json().catch(() => ({}))
  const ids = Array.isArray(body.ids)
    ? body.ids.filter((id: unknown) => typeof id === 'string' && id.trim()).slice(0, 25)
    : []
  const applyEmptyOnly = body.applyEmptyOnly !== false

  if (ids.length === 0) {
    return NextResponse.json({ error: 'Provide ids (up to 25).' }, { status: 400 })
  }

  const admin = getAdminSupabase()
  const { data: experiences, error } = await admin.from('experiences').select('*').in('id', ids)
  if (error) {
    return NextResponse.json({ error: 'Failed to load experiences.' }, { status: 500 })
  }

  const origin = request.nextUrl.origin
  const cookie = request.headers.get('cookie') || ''
  const results: Array<Record<string, unknown>> = []

  for (const exp of experiences || []) {
    const url = (exp.official_url || exp.booking_url || '').trim()
    if (!url) {
      results.push({ id: exp.id, slug: exp.slug, status: 'skipped', reason: 'No official or booking URL' })
      continue
    }

    let meta: {
      title?: string | null
      description?: string | null
      domain?: string | null
      scrapedContent?: string | null
    } = {}
    try {
      const metaRes = await fetch(`${origin}/api/metadata`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(cookie ? { cookie } : {}),
        },
        body: JSON.stringify({ url }),
        cache: 'no-store',
      })
      if (metaRes.ok) meta = await metaRes.json()
    } catch {
      // optional
    }

    let enrich: EnrichPayload = {}
    try {
      const enrichRes = await fetch(`${origin}/api/ai-enrich`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(cookie ? { cookie } : {}),
        },
        body: JSON.stringify({
          url,
          title: meta.title ?? exp.name,
          description: meta.description ?? exp.summary,
          domain: meta.domain ?? null,
          platform: null,
          scrapedContent: meta.scrapedContent || meta.description || null,
          multiPlace: false,
        }),
        cache: 'no-store',
      })
      if (enrichRes.ok) enrich = await enrichRes.json()
      else {
        results.push({ id: exp.id, slug: exp.slug, status: 'enrich_failed' })
        continue
      }
    } catch {
      results.push({ id: exp.id, slug: exp.slug, status: 'enrich_failed' })
      continue
    }

    const patch: Record<string, unknown> = {}
    const filled: string[] = []

    const setIfEmpty = (field: string, current: unknown, next: unknown) => {
      if (next == null || next === '') return
      if (applyEmptyOnly && current != null && current !== '' && !(Array.isArray(current) && current.length === 0)) {
        return
      }
      patch[field] = next
      filled.push(field)
    }

    setIfEmpty('summary', exp.summary, (enrich.suggestedDescription || meta.description || '').slice(0, 280) || null)
    setIfEmpty('description', exp.description, enrich.suggestedDescription || meta.description || null)
    setIfEmpty('city', exp.city, enrich.suggestedCity)
    setIfEmpty('country', exp.country, enrich.suggestedCountry)

    if (!exp.where_label && (enrich.suggestedCity || enrich.suggestedCountry)) {
      patch.where_label = [enrich.suggestedCity, enrich.suggestedCountry].filter(Boolean).join(', ')
      filled.push('where_label')
    }

    if ((!exp.official_url || applyEmptyOnly === false) && enrich.suggestedOfficialUrl) {
      const normalized = normalizeOfficialUrl(enrich.suggestedOfficialUrl)
      if (normalized) {
        if (!exp.official_url || !applyEmptyOnly) {
          patch.official_url = enrich.suggestedOfficialUrl
          patch.normalized_official_url = normalized
          filled.push('official_url')
        }
      }
    }

    const mappedCat = mapLegacyCategory(enrich.suggestedCategory ?? null)
    if (mappedCat && isExperienceCategory(String(mappedCat)) && (!applyEmptyOnly || !exp.category)) {
      // only fill category when explicitly not empty-only conflict — skip category overwrite when applyEmptyOnly
    }

    if (
      typeof enrich.suggestedPricePence === 'number' &&
      enrich.suggestedPriceSourceUrl &&
      (!applyEmptyOnly || (exp.adult_ticket_pence == null && exp.price_status === 'unknown'))
    ) {
      patch.adult_ticket_pence = enrich.suggestedPricePence
      patch.price_source = 'official_site'
      patch.price_source_url = enrich.suggestedPriceSourceUrl
      patch.price_status = 'estimated'
      if (enrich.suggestedPriceNote) {
        patch.price_note = enrich.suggestedPriceNote
      }
      filled.push('price')
    }

    if (
      enrich.suggestedEventStart &&
      (!exp.start_date || !applyEmptyOnly) &&
      exp.schedule_type !== 'permanent'
    ) {
      patch.start_date = enrich.suggestedEventStart
      if (enrich.suggestedEventEnd) patch.end_date = enrich.suggestedEventEnd
      patch.schedule_type = 'fixed'
      filled.push('dates')
    }

    const beforeReadiness = assessContentReadiness(exp)

    if (Object.keys(patch).length === 0) {
      results.push({
        id: exp.id,
        slug: exp.slug,
        status: 'no_empty_fields',
        suggestions: enrich,
        readiness: beforeReadiness,
        readiness_delta: 0,
      })
      continue
    }

    const { data: updatedRow, error: updateErr } = await admin
      .from('experiences')
      .update(patch)
      .eq('id', exp.id)
      .select('*')
      .single()
    if (updateErr) {
      results.push({ id: exp.id, slug: exp.slug, status: 'update_failed', error: updateErr.message })
      continue
    }

    const afterReadiness = assessContentReadiness(updatedRow ?? { ...exp, ...patch })
    results.push({
      id: exp.id,
      slug: exp.slug,
      status: 'updated',
      filled,
      suggestions: enrich,
      readiness: afterReadiness,
      readiness_delta: afterReadiness.score - beforeReadiness.score,
    })
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'experience.bulk_enrich',
    targetType: 'experience',
    targetId: null,
    meta: { count: ids.length, results: results.map((r) => ({ id: r.id, status: r.status })) },
  })

  return NextResponse.json({ results })
}
