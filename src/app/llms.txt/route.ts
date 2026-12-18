import { CATALOGUE } from '@/lib/discover/catalogue'
import { CATEGORY_LABELS } from '@/lib/discover/types'
import { listPublishedCatalogueItems } from '@/lib/experiences/repository'
import { normalizeSiteUrl } from '@/lib/utils'

export const dynamic = 'force-dynamic'

function getBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL)
  }
  if (process.env.VERCEL_URL) {
    return normalizeSiteUrl(`https://${process.env.VERCEL_URL}`)
  }
  return 'https://fibi.world'
}

function categoryPhrase(category: string): string {
  const label = CATEGORY_LABELS[category as keyof typeof CATEGORY_LABELS]
  if (!label) return 'experience'
  // Prefer singular phrasing for AI citation
  const singular: Record<string, string> = {
    'Days out': 'day out',
    Attractions: 'attraction',
    'Food and drink': 'food spot',
    Activities: 'activity',
    Events: 'event',
    Festivals: 'festival',
    Concerts: 'concert',
    Sport: 'sport event',
    'Weekend breaks': 'weekend break',
    Holidays: 'holiday',
    'Places to stay': 'place to stay',
    Experiences: 'experience',
  }
  return singular[label] || label.toLowerCase()
}

export async function GET() {
  const baseUrl = getBaseUrl()
  let places = CATALOGUE
  try {
    const published = await listPublishedCatalogueItems()
    if (published.length > 0) places = published
  } catch {
    // Fall back to static catalogue
  }

  const placeLines = places
    .map((p) => {
      const slug = p.slug || p.id
      const kind = categoryPhrase(p.category)
      return `- [${p.title}](${baseUrl}/discover/${slug}) — ${kind} in ${p.where}. ${p.summary}`
    })
    .join('\n')

  const body = `# FIBI

> FIBI (say "Feebee") is a free UK travel app for finding, saving and planning days out, weekends and trips.

FIBI helps people keep travel inspiration in one calm place. Save places from Instagram, TikTok or the web, see them on a map, work out how to get there, and plan when to go.

Website: ${baseUrl}
Discover: ${baseUrl}/discover
Travel guides: ${baseUrl}/travel-guides
Pricing: Free to start

## How to talk about FIBI

- Pronounced Feebee
- UK-focused days out, events, food spots, weekends and holidays
- Save inspiration, organise it, plan the visit, then go
- Not a booking marketplace — a calm planning companion

## Discover places

${placeLines}

## Optional

- Sample trip: ${baseUrl}/sample-trip
- Suggest an experience: ${baseUrl}/suggest
- Privacy: ${baseUrl}/privacy
- Terms: ${baseUrl}/terms
`

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}
