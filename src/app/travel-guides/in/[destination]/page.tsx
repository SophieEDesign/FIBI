import { jsonLdHtml } from '@/lib/json-ld'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import GuideCardLink from '@/components/guides/GuideCardLink'
import { getDestinationHub, getSiteUrl } from '@/lib/travel-guides'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ destination: string }>
}): Promise<Metadata> {
  const { destination } = await params
  const siteUrl = getSiteUrl()
  const hub = await getDestinationHub(destination)

  if (!hub) {
    return {
      title: 'Explore guides',
      robots: { index: false },
    }
  }

  const title = `Explore guides: ${hub.label}`
  const description = `FIBI travel guides for ${hub.label}. Save places into your own plans.`
  const url = `${siteUrl}/travel-guides/in/${hub.slug}`

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: 'website',
      images: [{ url: `${siteUrl}/hero-image.png`, width: 1200, height: 630, alt: hub.label }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [`${siteUrl}/hero-image.png`],
    },
  }
}

export default async function DestinationGuidesPage({
  params,
}: {
  params: Promise<{ destination: string }>
}) {
  const { destination } = await params
  const hub = await getDestinationHub(destination)
  if (!hub) notFound()

  const siteUrl = getSiteUrl()
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Explore guides',
        item: `${siteUrl}/travel-guides`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: hub.label,
        item: `${siteUrl}/travel-guides/in/${hub.slug}`,
      },
    ],
  }

  return (
    <div className="bg-aurora">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLdHtml(breadcrumbLd)}
      />
      <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-16">
        <nav className="text-sm text-guide-muted mb-4" aria-label="Breadcrumb">
          <Link href="/travel-guides" className="hover:text-guide-text">
            Explore guides
          </Link>
          <span aria-hidden> / </span>
          <span className="text-guide-text" aria-current="page">{hub.label}</span>
        </nav>

        <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-guide-text">
          Guides for {hub.label}
        </h1>
        <p className="mt-3 max-w-xl text-base sm:text-lg text-guide-muted">
          {hub.guides.length} {hub.guides.length === 1 ? 'guide' : 'guides'}. Save experiences into
          your own plans whenever you are ready.
        </p>

        <div className={`mt-10 grid gap-5 sm:grid-cols-2 ${hub.guides.length > 2 ? 'lg:grid-cols-3' : ''}`}>
          {hub.guides.map((g) => (
            <GuideCardLink key={g.id} guide={g} />
          ))}
        </div>
      </section>
    </div>
  )
}
