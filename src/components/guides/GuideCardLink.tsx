import Link from 'next/link'
import type { GuideCard } from '@/lib/travel-guides-shared'
import { formatGuideDate } from '@/lib/travel-guides-shared'

interface GuideCardLinkProps {
  guide: GuideCard
  className?: string
  /** Default `/travel-guides` — use `/app/guides` inside the logged-in app. */
  basePath?: string
  /** `hero` and `wide` sit side by side from the `md` breakpoint. */
  variant?: 'default' | 'hero' | 'wide'
}

export default function GuideCardLink({
  guide,
  className = '',
  basePath = '/travel-guides',
  variant = 'default',
}: GuideCardLinkProps) {
  const place = guide.destination_name || guide.city
  const location = [place, guide.country !== place ? guide.country : null]
    .filter(Boolean)
    .join(', ')
  const updated = formatGuideDate(guide.updated_at || guide.published_at)
  const placeCount = guide.place_count ?? 0
  const meta = [
    location,
    placeCount > 0 ? `${placeCount} place${placeCount === 1 ? '' : 's'}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const excerpt = guide.excerpt?.trim()
  const hero = variant === 'hero'
  const split = variant !== 'default'
  const isPublic = !basePath.startsWith('/app')
  const Heading = hero ? 'h2' : 'h3'

  return (
    <Link
      href={`${basePath}/${guide.slug}`}
      data-theme={isPublic ? 'dark' : undefined}
      className={`guide-theme group relative flex flex-col overflow-hidden rounded-2xl border border-guide-line bg-guide-card transition-colors duration-base ease-out hover:border-guide-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
        hero
          ? 'md:grid md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]'
          : split
            ? 'md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'
            : ''
      } ${className}`}
    >
      <div
        className={`relative aspect-[16/10] overflow-hidden bg-guide-raised ${
          hero ? 'md:aspect-auto md:min-h-[400px]' : split ? 'md:aspect-auto md:min-h-[240px]' : ''
        }`}
      >
        {guide.cover_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={guide.cover_image_url}
            alt=""
            loading={hero ? 'eager' : 'lazy'}
            fetchPriority={hero ? 'high' : undefined}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-slow ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : (
          <div className="absolute inset-0 bg-guide-raised bg-aurora" />
        )}
      </div>
      <div
        className={`flex flex-1 flex-col ${
          hero ? 'justify-center p-6 sm:p-8 lg:p-10' : split ? 'p-5 md:justify-center md:p-8' : 'p-5'
        }`}
      >
        {meta && (
          <p className="mb-2 text-xs font-medium uppercase tracking-[0.1em] text-guide-accent">
            {meta}
          </p>
        )}
        <Heading
          className={`font-semibold tracking-[-0.02em] text-guide-text text-balance ${
            hero ? 'text-2xl sm:text-3xl lg:text-4xl leading-tight' : split ? 'text-xl sm:text-2xl' : 'text-xl'
          }`}
        >
          {guide.title}
        </Heading>
        {excerpt && (
          <p
            className={`line-clamp-2 leading-relaxed text-guide-muted ${
              hero ? 'mt-3 text-base sm:text-lg' : 'mt-2 text-sm'
            }`}
          >
            {excerpt}
          </p>
        )}
        <div className={split ? 'mt-5' : 'mt-auto pt-4'}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            {hero ? (
              <span className="inline-flex h-11 items-center rounded-full bg-sky-400 px-5 text-sm font-medium text-night-950 transition-colors group-hover:bg-sky-300">
                Read the guide →
              </span>
            ) : (
              <span className="text-sm font-medium text-guide-accent">Read the guide →</span>
            )}
            {updated && <span className="text-xs text-guide-muted">Updated {updated}</span>}
          </div>
        </div>
      </div>
    </Link>
  )
}
