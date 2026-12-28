import { jsonLdHtml } from '@/lib/json-ld'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import GuideCardLink from '@/components/guides/GuideCardLink'
import {
  getExperienceDestinationHub,
  listExperienceDestinationHubs,
} from '@/lib/discover/destinations'
import { CATEGORY_LABELS } from '@/lib/discover/types'
import type { CatalogueItem } from '@/lib/discover/types'
import { coverForExperience } from '@/lib/discover/editorial-images'
import { getSiteUrl } from '@/lib/travel-guides-shared'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const siteUrl = getSiteUrl()
  const hub = await getExperienceDestinationHub(slug)

  if (!hub) {
    return {
      title: 'Browse by place',
      robots: { index: false, follow: true },
    }
  }

  const title = `Things to do in ${hub.label}`
  const description = `Experiences, places to stay and food in ${hub.label}. Save what you love into a calm plan.`
  const url = `${siteUrl}/discover/in/${hub.slug}`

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
  }
}

function HubSection({
  title,
  subtitle,
  items,
}: {
  title: string
  subtitle?: string
  items: CatalogueItem[]
}) {
  if (items.length === 0) return null
  return (
    <section className="mt-12" aria-label={title}>
      <h2 className="text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em]">{title}</h2>
      {subtitle ? <p className="mt-1.5 text-mist-muted">{subtitle}</p> : null}
      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const cover = coverForExperience(item)
          return (
            <Link
              key={item.id}
              href={`/discover/${item.slug || item.id}`}
              className="group relative flex flex-col overflow-hidden rounded-[22px] border border-night-700 bg-night-800"
            >
              <div className="relative aspect-[4/5] overflow-hidden bg-night-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cover.src}
                  alt={cover.alt}
                  className="absolute inset-0 h-full w-full object-cover"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-night-950 via-night-950/25 to-transparent" />
                <span className="absolute left-3 top-3 inline-flex h-7 items-center rounded-full bg-night-950/55 px-2.5 text-xs font-medium backdrop-blur">
                  {CATEGORY_LABELS[item.category]}
                </span>
                <div className="absolute inset-x-0 bottom-0 p-4">
                  <h3 className="text-[17px] font-semibold leading-snug">{item.title}</h3>
                  <p className="mt-1 text-sm text-mist-muted">{item.where}</p>
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

export default async function DiscoverDestinationPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const hub = await getExperienceDestinationHub(slug)
  if (!hub) notFound()

  const siteUrl = getSiteUrl()
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Discover',
        item: `${siteUrl}/discover`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: hub.label,
        item: `${siteUrl}/discover/in/${hub.slug}`,
      },
    ],
  }

  const siblings = (await listExperienceDestinationHubs())
    .filter((h) => h.slug !== hub.slug)
    .slice(0, 8)

  return (
    <div className="bg-night-950 min-h-screen text-mist">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLdHtml(breadcrumbLd)}
      />
      <section className="max-w-[1180px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-16">
        <nav className="text-xs text-mist-faint mb-4" aria-label="Breadcrumb">
          <Link href="/discover" className="hover:text-mist">
            Discover
          </Link>
          <span aria-hidden> / </span>
          <span className="text-mist">{hub.label}</span>
        </nav>

        <p className="text-sm font-medium text-sky-300">Browse by place</p>
        <h1 className="mt-2 text-3xl sm:text-5xl font-semibold tracking-tight">
          In {hub.label}
        </h1>
        <p className="mt-3 max-w-xl text-base sm:text-lg text-mist-muted">
          {hub.totalPublished} published{' '}
          {hub.totalPublished === 1 ? 'experience' : 'experiences'}
          {hub.guides.length > 0
            ? ` · ${hub.guides.length} ${hub.guides.length === 1 ? 'guide' : 'guides'}`
            : ''}
          . Save what you love into your own plans.
        </p>

        <HubSection title="Experiences" items={hub.experiences} />
        <HubSection
          title="Places to stay"
          subtitle="Indicative stays nearby — check rates before you book."
          items={hub.stays}
        />
        <HubSection title="Food and drink" items={hub.restaurants} />
        <HubSection title="Events" items={hub.events} />

        {hub.guides.length > 0 ? (
          <section className="mt-12" aria-label="Guides">
            <h2 className="text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em]">Guides</h2>
            <p className="mt-1.5 text-mist-muted">Longer reading for {hub.label}.</p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {hub.guides.map((g) => (
                <GuideCardLink key={g.id} guide={g} />
              ))}
            </div>
          </section>
        ) : null}

        {hub.collections.length > 0 ? (
          <section className="mt-12" aria-label="Collections">
            <h2 className="text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em]">
              Ready-made boards
            </h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              {hub.collections.map((board) => (
                <Link
                  key={board.id}
                  href={`/board/${board.public_slug}`}
                  className="rounded-[22px] border border-night-700 bg-night-800 p-5 hover:border-sky-400/50 transition-colors"
                >
                  <p className="text-xs font-medium text-sky-300">Board</p>
                  <h3 className="mt-1.5 text-base font-semibold">{board.name}</h3>
                  <p className="mt-1 text-xs text-mist-faint">
                    {board.place_count} {board.place_count === 1 ? 'place' : 'places'}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {siblings.length > 0 ? (
          <section className="mt-16" aria-label="More places">
            <h2 className="text-lg font-semibold">More places to browse</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {siblings.map((h) => (
                <Link
                  key={h.slug}
                  href={`/discover/in/${h.slug}`}
                  className="inline-flex h-9 items-center rounded-full border border-night-600 px-3.5 text-sm text-mist hover:border-sky-400/50"
                >
                  {h.label}
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </section>
    </div>
  )
}
