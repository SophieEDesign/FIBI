import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase } from '@/lib/admin'
import { isUuid } from '@/lib/experiences/repository'
import { isUrlSafeForFetch } from '@/lib/ssrf'

export const dynamic = 'force-dynamic'

/**
 * Server-side affiliate outbound redirector.
 * Resolves active partner links without exposing partner tracking templates in client bundles
 * and never attaches private user identifiers.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  if (!isUuid(id) || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: 'Link not found.' }, { status: 404 })
  }

  try {
    const admin = getAdminSupabase()
    const { data: linkRow, error } = await admin
      .from('experience_affiliate_links')
      .select('id, experience_id, destination_url, tracking_param_template, is_active')
      .eq('id', id)
      .eq('is_active', true)
      .maybeSingle()

    if (error || !linkRow) {
      return NextResponse.json({ error: 'Link not found.' }, { status: 404 })
    }

    const { data: exp } = await admin
      .from('experiences')
      .select('id, status')
      .eq('id', linkRow.experience_id)
      .eq('status', 'published')
      .maybeSingle()

    if (!exp) {
      return NextResponse.json({ error: 'Link not found.' }, { status: 404 })
    }

    if (!isUrlSafeForFetch(linkRow.destination_url)) {
      return NextResponse.json({ error: 'Invalid destination link.' }, { status: 400 })
    }

    // Best-effort click log for affiliate reporting (never blocks redirect).
    try {
      await admin.from('affiliate_link_clicks').insert({
        affiliate_link_id: linkRow.id,
        experience_id: linkRow.experience_id,
      })
    } catch {
      // Table may not exist yet; redirect still proceeds.
    }

    const target = new URL(linkRow.destination_url)
    if (linkRow.tracking_param_template) {
      const extraParams = new URLSearchParams(
        linkRow.tracking_param_template.replace(/^\?/, '')
      )
      extraParams.forEach((val, key) => {
        if (!target.searchParams.has(key)) {
          target.searchParams.set(key, val)
        }
      })
    }

    return NextResponse.redirect(target.toString(), {
      status: 307,
      headers: {
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer-when-downgrade',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Link unavailable.' }, { status: 500 })
  }
}
