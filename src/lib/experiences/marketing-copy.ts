/**
 * Brand-voice marketing copy packs from a canonical experience.
 * Never invents prices or dates.
 */

import { createModule, modulesToHtml, type EmailModule } from '@/lib/email-modules'
import { addEmailUtm } from '@/lib/email-utm'

export type MarketingExperience = {
  id: string
  slug: string
  name: string
  summary: string | null
  description: string | null
  city: string | null
  region: string | null
  country: string | null
  tags: string[]
  price_status: string
  official_url: string | null
  seo_title: string | null
  seo_description: string | null
  image_alt_candidate: string | null
  media?: Array<{ image_url: string; alt_text: string | null }>
}

function whereLine(exp: MarketingExperience): string {
  return [exp.city, exp.region, exp.country].filter(Boolean).join(', ')
}

function discoverUrl(slug: string): string {
  return `https://fibi.world/discover/${slug}`
}

function priceLine(exp: MarketingExperience): string | null {
  if (exp.price_status === 'free') return 'General admission is free.'
  if (exp.price_status === 'unknown') return 'Check current prices before you go.'
  return 'Check current prices before you go.'
}

export function buildInstagramPack(exp: MarketingExperience) {
  const where = whereLine(exp)
  const body = [
    exp.name,
    '',
    exp.summary || 'A place worth keeping.',
    where ? `\n${where}` : '',
    '',
    priceLine(exp),
    '',
    'Save it on FIBI so it stays with the rest of your plans.',
  ]
    .filter((line) => line !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  const hashtags = [
    '#FIBI',
    ...exp.tags.slice(0, 6).map((t) => `#${t.replace(/\s+/g, '')}`),
  ]

  return {
    caption: body,
    alt_text: exp.media?.[0]?.alt_text || exp.image_alt_candidate || exp.name,
    crop_note: 'Square (1:1) crop of the licensed hero image.',
    hashtags,
    link_sticker_url: discoverUrl(exp.slug),
  }
}

export function buildPinterestPack(exp: MarketingExperience) {
  const where = whereLine(exp)
  const description = [
    exp.summary || exp.description || 'A calm place to keep on your list.',
    where ? `In ${where}.` : null,
    priceLine(exp),
  ]
    .filter(Boolean)
    .join(' ')

  return {
    pin_title: (exp.seo_title || exp.name).slice(0, 100),
    description: description.slice(0, 500),
    crop_note: 'Vertical 2:3 crop of the licensed hero image.',
    destination_url: discoverUrl(exp.slug),
    alt_text: exp.media?.[0]?.alt_text || exp.image_alt_candidate || exp.name,
  }
}

export function buildEmailModules(exp: MarketingExperience): EmailModule[] {
  const modules: EmailModule[] = []
  modules.push({ ...createModule('heading'), heading: exp.name })

  const paras = [
    exp.summary || 'A place worth keeping.',
    whereLine(exp) ? `In ${whereLine(exp)}.` : null,
    priceLine(exp),
  ].filter(Boolean)

  modules.push({
    ...createModule('text'),
    html: paras.map((p) => `<p>${escapeHtml(p!)}</p>`).join(''),
  })

  const image = exp.media?.[0]
  if (image?.image_url) {
    modules.push({
      ...createModule('image'),
      src: image.image_url,
      alt: image.alt_text || exp.name,
    })
  }

  modules.push({
    ...createModule('button'),
    label: 'See on FIBI',
    url: addEmailUtm(discoverUrl(exp.slug), 'content_studio'),
  })

  return modules
}

export function buildEmailHtml(exp: MarketingExperience): string {
  return modulesToHtml(buildEmailModules(exp))
}

export function buildSeoGuideDraft(exp: MarketingExperience) {
  const title = exp.seo_title || `${exp.name}: a calm day to keep`
  const excerpt = exp.seo_description || exp.summary || `Keep ${exp.name} on your list.`
  return {
    title: title.slice(0, 120),
    slug: `guide-${exp.slug}`.slice(0, 60),
    excerpt: excerpt.slice(0, 280),
    introduction: [
      exp.description || exp.summary || '',
      priceLine(exp),
      exp.official_url ? `Official details: ${exp.official_url}` : null,
    ]
      .filter(Boolean)
      .join('\n\n'),
    seo_title: title.slice(0, 70),
    seo_description: excerpt.slice(0, 160),
    destination_name: exp.name,
    city: exp.city,
    region: exp.region,
    country: exp.country,
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
