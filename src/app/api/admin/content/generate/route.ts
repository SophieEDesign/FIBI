import { NextRequest, NextResponse } from 'next/server'
import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { writeAdminAuditLog } from '@/lib/admin-audit'
import {
  buildEmailHtml,
  buildEmailModules,
  buildInstagramPack,
  buildPinterestPack,
  buildSeoGuideDraft,
  type MarketingExperience,
} from '@/lib/experiences/marketing-copy'
import { slugify } from '@/lib/slugify'

export const dynamic = 'force-dynamic'

const CHANNELS = new Set(['email', 'instagram', 'pinterest', 'seo_guide'])

/**
 * POST /api/admin/content/generate
 * Generate marketing artifacts from an experience.
 * Body: { experienceId: string, channel: 'email' | 'instagram' | 'pinterest' | 'seo_guide' }
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth

  const body = await request.json().catch(() => ({}))
  const experienceId = typeof body.experienceId === 'string' ? body.experienceId.trim() : ''
  const channel = typeof body.channel === 'string' ? body.channel.trim() : ''

  if (!experienceId || !CHANNELS.has(channel)) {
    return NextResponse.json(
      { error: 'experienceId and channel (email|instagram|pinterest|seo_guide) are required.' },
      { status: 400 }
    )
  }

  const admin = getAdminSupabase()
  const { data: exp, error } = await admin.from('experiences').select('*').eq('id', experienceId).maybeSingle()
  if (error || !exp) {
    return NextResponse.json({ error: 'Experience not found.' }, { status: 404 })
  }

  // Prefer licensed primary media only — never social CDN candidates.
  const { data: media } = await admin
    .from('experience_media')
    .select('image_url, alt_text, license_type')
    .eq('experience_id', experienceId)
    .order('display_order', { ascending: true })
    .limit(3)

  const licensedMedia = (media || []).filter(
    (m: { image_url?: string | null; license_type?: string | null }) =>
      Boolean(m.image_url && m.license_type)
  )

  if (exp.status !== 'published' && exp.status !== 'draft') {
    return NextResponse.json(
      { error: 'Generate marketing from a draft or published experience.' },
      { status: 400 }
    )
  }

  const marketingExp: MarketingExperience = {
    id: exp.id,
    slug: exp.slug,
    name: exp.name,
    summary: exp.summary,
    description: exp.description,
    city: exp.city,
    region: exp.region,
    country: exp.country,
    tags: Array.isArray(exp.tags) ? exp.tags : [],
    price_status: exp.price_status,
    official_url: exp.official_url,
    seo_title: exp.seo_title ?? null,
    seo_description: exp.seo_description ?? null,
    image_alt_candidate: exp.image_alt_candidate ?? null,
    media: licensedMedia.map((m: { image_url: string; alt_text: string | null }) => ({
      image_url: m.image_url,
      alt_text: m.alt_text,
    })),
  }

  let artifactBody: Record<string, unknown> = {}
  let title = exp.name
  let linked: Record<string, unknown> = {}

  if (channel === 'instagram') {
    artifactBody = buildInstagramPack(marketingExp)
    title = `Instagram — ${exp.name}`
  } else if (channel === 'pinterest') {
    artifactBody = buildPinterestPack(marketingExp)
    title = `Pinterest — ${exp.name}`
  } else if (channel === 'email') {
    const modules = buildEmailModules(marketingExp)
    const html = buildEmailHtml(marketingExp)
    artifactBody = { modules, html, subject: exp.name, preview_text: exp.summary }

    // Prefer an existing template; fall back to system-update if present
    const { data: templates } = await admin.from('email_templates').select('slug').limit(20)
    const templateSlug =
      templates?.find((t) => t.slug === 'system-update')?.slug ||
      templates?.[0]?.slug ||
      null

    if (templateSlug) {
      const { data: campaign, error: campErr } = await admin
        .from('email_campaigns')
        .insert({
          name: `Content Studio — ${exp.name}`.slice(0, 120),
          template_slug: templateSlug,
          status: 'draft',
          subject: exp.name,
          preview_text: exp.summary,
          from_name: 'Sophie at FIBI',
          from_email: 'hello@fibi.world',
          html_content: html,
          modules_json: modules,
        })
        .select('id, name, status')
        .single()

      if (!campErr && campaign) {
        linked.campaign = campaign
        artifactBody.campaign_id = campaign.id
      }
    }
    title = `Email — ${exp.name}`
  } else if (channel === 'seo_guide') {
    const draft = buildSeoGuideDraft(marketingExp)
    let guideSlug = slugify(draft.slug) || `guide-${exp.slug}`
    const { data: clash } = await admin
      .from('travel_guides')
      .select('id')
      .eq('slug', guideSlug)
      .maybeSingle()
    if (clash) guideSlug = `${guideSlug}-${Date.now().toString(36).slice(-4)}`

    const { data: guide, error: guideErr } = await admin
      .from('travel_guides')
      .insert({
        title: draft.title,
        slug: guideSlug,
        excerpt: draft.excerpt,
        introduction: draft.introduction,
        seo_title: draft.seo_title,
        seo_description: draft.seo_description,
        destination_name: draft.destination_name,
        city: draft.city,
        region: draft.region,
        country: draft.country,
        status: 'draft',
        featured: false,
        author_name: 'FIBI',
      })
      .select('id, slug, title, status')
      .single()

    if (!guideErr && guide) {
      await admin.from('travel_guide_places').insert({
        guide_id: guide.id,
        name: exp.name,
        description: exp.summary,
        experience_id: exp.id,
        display_order: 0,
        location_city: exp.city,
        location_country: exp.country,
        source_url: exp.official_url,
        latitude: exp.latitude,
        longitude: exp.longitude,
      })
      linked.guide = guide
      artifactBody = { ...draft, guide_id: guide.id, guide_slug: guide.slug }
    } else {
      artifactBody = draft
      if (guideErr) artifactBody.error = guideErr.message
    }
    title = `SEO guide — ${exp.name}`
  }

  const { data: artifact, error: artErr } = await admin
    .from('content_studio_artifacts')
    .insert({
      experience_id: exp.id,
      channel,
      title,
      body_json: artifactBody,
      status: 'draft',
      created_by: auth.userId,
    })
    .select('*')
    .single()

  if (artErr) {
    console.error('[content/generate] artifact', artErr)
    // Still return generated body if table missing / not migrated yet
    return NextResponse.json(
      {
        channel,
        title,
        body: artifactBody,
        linked,
        warning: 'Artifact table write failed — content still returned.',
        error: artErr.message,
      },
      { status: 201 }
    )
  }

  await writeAdminAuditLog(admin, {
    actorId: auth.userId,
    action: 'content.generate',
    targetType: 'experience',
    targetId: exp.id,
    meta: { channel, artifactId: artifact.id },
  })

  return NextResponse.json(
    {
      artifact,
      channel,
      title,
      body: artifactBody,
      linked,
    },
    { status: 201 }
  )
}
