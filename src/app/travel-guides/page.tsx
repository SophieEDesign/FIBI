import { cache } from 'react'
import type { Metadata } from 'next'
import GuidesHub from '@/components/guides/GuidesHub'
import { getSiteUrl, leadGuide, listPublishedGuides } from '@/lib/travel-guides'

export const dynamic = 'force-dynamic'

const loadGuides = cache(() => listPublishedGuides())

const TITLE = 'Travel guides: places worth saving, by destination'
const DESCRIPTION =
  'Travel guides for the UK and beyond, from North Wales to Mallorca. Find hidden beaches, villages and views, then save the places you love to FIBI.'

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = getSiteUrl()
  const lead = leadGuide(await loadGuides())
  const cover = lead?.cover_image_url
  const image = cover || `${siteUrl}/hero-image.png`

  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: `${siteUrl}/travel-guides` },
    openGraph: {
      title: TITLE,
      description: DESCRIPTION,
      url: `${siteUrl}/travel-guides`,
      type: 'website',
      images: [
        cover
          ? { url: image, alt: lead!.title }
          : { url: image, width: 1200, height: 630, alt: 'FIBI' },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: TITLE,
      description: DESCRIPTION,
      images: [image],
    },
  }
}

function jsonLd(value: object) {
  return { __html: JSON.stringify(value).replace(/</g, '\\u003c') }
}

export default async function TravelGuidesHubPage() {
  const guides = await loadGuides()
  const siteUrl = getSiteUrl()
  const url = `${siteUrl}/travel-guides`

  const collectionLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: TITLE,
    description: DESCRIPTION,
    url,
    publisher: { '@type': 'Organization', name: 'FIBI', url: siteUrl },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: guides.length,
      itemListElement: guides.map((guide, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: guide.title,
        url: `${url}/${guide.slug}`,
      })),
    },
  }

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
      { '@type': 'ListItem', position: 2, name: 'Travel guides', item: url },
    ],
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(collectionLd)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(breadcrumbLd)} />
      <GuidesHub guides={guides} />
    </>
  )
}
