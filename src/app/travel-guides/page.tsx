import type { Metadata } from 'next'
import Link from 'next/link'
import GuideCardLink from '@/components/guides/GuideCardLink'
import {
  getSiteUrl,
  listGuideDestinations,
  listPublishedGuides,
} from '@/lib/travel-guides'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = getSiteUrl()
  const title = 'Explore guides | FIBI'
  const description =
    'Destination guides from FIBI. Save the experiences you love straight into your own plans.'

  return {
    title,
    description,
    alternates: { canonical: `${siteUrl}/travel-guides` },
    openGraph: {
      title,
      description,
      url: `${siteUrl}/travel-guides`,
      type: 'website',
      images: [{ url: `${siteUrl}/hero-image.png`, width: 1200, height: 630, alt: 'FIBI' }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [`${siteUrl}/hero-image.png`],
    },
  }
}

export default async function TravelGuidesHubPage() {
  const [featured, latest, destinations] = await Promise.all([
    listPublishedGuides({ featuredOnly: true, limit: 6 }),
    listPublishedGuides({ limit: 12 }),
    listGuideDestinations(),
  ])

  const featuredIds = new Set(featured.map((g) => g.id))
  const latestOnly = latest.filter((g) => !featuredIds.has(g.id)).slice(0, 8)
  const hubDestinations = destinations.filter((d) => d.count >= 2)
  const latestGuides = featured.length > 0 ? latestOnly : latest
  const showEmpty = featured.length === 0 && latestGuides.length === 0

  return (
    <div className="bg-aurora">
      <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-16">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-sky-300">Explore guides</p>
            <h1 className="mt-2 text-3xl sm:text-5xl font-semibold tracking-tight">
              Places worth saving, organised by destination.
            </h1>
            <p className="mt-3 max-w-2xl text-base sm:text-lg text-mist-muted">
              Editorial guides from FIBI. Read them without an account, then save what you love into
              your own plans.
            </p>
          </div>
          <Link
            href="/collections"
            className="inline-flex items-center h-11 px-5 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-800 transition-colors"
          >
            Browse collections
          </Link>
        </div>

        {hubDestinations.length > 0 && (
          <div className="mt-10">
            <h2 className="text-sm font-medium text-mist mb-3">Browse by destination</h2>
            <div className="flex flex-wrap gap-2">
              {hubDestinations.map((d) => (
                <Link
                  key={d.slug}
                  href={`/travel-guides/in/${d.slug}`}
                  className="px-3.5 py-1.5 rounded-full border border-night-600 text-sm text-mist-muted hover:border-sky-400/50 hover:text-mist transition-colors"
                >
                  {d.label}
                </Link>
              ))}
            </div>
          </div>
        )}

        {showEmpty ? (
          <div className="mt-10 rounded-2xl border border-night-700 bg-night-800/80 p-8 text-center space-y-3">
            <p className="text-lg font-medium text-mist">No guides published yet.</p>
            <p className="text-sm text-mist-muted max-w-md mx-auto">
              Check back soon — or explore places on Discover in the meantime.
            </p>
            <div className="pt-2">
              <Link
                href="/discover"
                className="inline-flex items-center h-11 px-6 rounded-full bg-sky-400 text-night-950 text-sm font-medium hover:bg-sky-300 transition-colors"
              >
                Explore Discover
              </Link>
            </div>
          </div>
        ) : (
          <>
            {featured.length > 0 && (
              <section className="mt-12">
                <h2 className="text-xl font-semibold text-mist mb-6">Featured</h2>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {featured.map((g) => (
                    <GuideCardLink key={g.id} guide={g} />
                  ))}
                </div>
              </section>
            )}

            {latestGuides.length > 0 && (
              <section className="mt-12">
                <h2 className="text-xl font-semibold text-mist mb-6">
                  {featured.length > 0 ? 'Latest' : 'Guides'}
                </h2>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {latestGuides.map((g) => (
                    <GuideCardLink key={g.id} guide={g} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </section>
    </div>
  )
}
