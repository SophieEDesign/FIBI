import Link from 'next/link'
import GuideCardLink from '@/components/guides/GuideCardLink'
import {
  guideDestinationChips,
  leadGuide,
  type GuideCard,
} from '@/lib/travel-guides-shared'

interface GuidesHubProps {
  /** Every published guide, newest first. */
  guides: GuideCard[]
  basePath?: string
}

const secondaryLink =
  'inline-flex h-11 items-center rounded-full border border-guide-line-strong px-6 text-sm font-medium text-guide-text transition-colors hover:bg-guide-raised'
const quietLink = 'font-medium text-guide-accent underline-offset-4 hover:underline'

export default function GuidesHub({ guides, basePath = '/travel-guides' }: GuidesHubProps) {
  const inApp = basePath.startsWith('/app')
  const chips = guideDestinationChips(guides, basePath)
  const lead = leadGuide(guides)
  const rest = guides.filter((g) => g.id !== lead?.id)
  // Featured guides first, then the newest.
  const more = [...rest.filter((g) => g.featured), ...rest.filter((g) => !g.featured)]
  const heading = more.some((g) => g.featured) ? 'More guides' : 'Latest'

  return (
    <div className={`guide-theme bg-guide-page bg-aurora ${inApp ? 'min-h-screen pb-20 md:pb-8' : ''}`}>
      <div className="mx-auto max-w-[1120px] px-5 pb-16 pt-10 sm:px-8 sm:pt-14">
        <header>
          <p className="text-sm font-medium text-guide-accent">Explore guides</p>
          <h1 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight text-guide-text text-balance sm:text-5xl">
            Places worth saving, organised by destination.
          </h1>
          <p className="mt-3 max-w-2xl text-base text-guide-muted sm:text-lg">
            Editorial guides from FIBI. Wander through a place, then save what you love into your
            own plans.
          </p>
          <p className="mt-3 text-sm text-guide-muted">
            {inApp ? 'Less scrolling. More living.' : 'Free. No account needed to explore.'}
          </p>
        </header>

        {chips.length > 0 && (
          <nav className="mt-8" aria-label="Browse by destination">
            <h2 className="mb-3 text-sm font-medium text-guide-text">Browse by destination</h2>
            <ul className="flex flex-wrap gap-2">
              {chips.map((chip) => (
                <li key={chip.slug}>
                  <Link
                    href={chip.href}
                    className="inline-flex min-h-10 items-center gap-2 rounded-full border border-guide-line-strong bg-guide-card px-4 text-sm text-guide-text transition-colors hover:border-sky-400"
                  >
                    {chip.label}
                    {chip.count > 1 && <span className="text-xs text-guide-muted">{chip.count}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {!lead ? (
          <div className="mt-10 rounded-2xl border border-guide-line bg-guide-card p-8 text-center sm:p-12">
            <h2 className="text-xl font-semibold text-guide-text">New guides are on their way.</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-guide-muted">
              We&apos;re putting the next ones together. In the meantime, there&apos;s plenty to
              look through.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/discover"
                className="inline-flex h-11 items-center rounded-full bg-sky-400 px-6 text-sm font-medium text-night-950 transition-colors hover:bg-sky-300"
              >
                Explore Discover
              </Link>
              <Link href="/collections" className={secondaryLink}>
                Browse collections
              </Link>
            </div>
          </div>
        ) : (
          <>
            <section className="mt-8 sm:mt-10" aria-label="Featured guide">
              <GuideCardLink guide={lead} basePath={basePath} variant="hero" />
            </section>

            {more.length > 0 && (
              <section className="mt-12">
                <h2 className="mb-5 text-xl font-semibold text-guide-text sm:text-2xl">{heading}</h2>
                <div
                  className={`grid gap-5 sm:gap-6 ${
                    more.length === 1 ? '' : more.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'
                  }`}
                >
                  {more.map((g) => (
                    <GuideCardLink
                      key={g.id}
                      guide={g}
                      basePath={basePath}
                      variant={more.length === 1 ? 'wide' : 'default'}
                    />
                  ))}
                </div>
              </section>
            )}

            <p className="mt-12 border-t border-guide-line pt-6 text-sm text-guide-muted">
              Still looking? Browse{' '}
              <Link href="/collections" className={quietLink}>
                collections
              </Link>{' '}
              or find something new on{' '}
              <Link href="/discover" className={quietLink}>
                Discover
              </Link>
              .
            </p>
          </>
        )}
      </div>
    </div>
  )
}
