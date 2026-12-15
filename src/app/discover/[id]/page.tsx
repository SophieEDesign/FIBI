import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import DiscoverSearch from '@/components/DiscoverSearch'
import { EMPTY_DEFAULTS } from '@/lib/discover/search-defaults'
import ExperienceCostPanel from '@/components/ExperienceCostPanel'
import ExperienceMediaGallery from '@/components/ExperienceMediaGallery'
import { describeSchedule } from '@/components/ExperienceCard'
import { formatDuration } from '@/lib/costing/distance'
import { estimateRoute, metresToMiles } from '@/lib/costing/providers/route'
import { priceItem } from '@/lib/discover/afford'
import {
  getPublishedExperienceDetail,
  getPublishedSuggestedByCredit,
} from '@/lib/experiences/repository'
import { parseDiscoverQuery } from '@/lib/discover/parse'
import { CATEGORY_LABELS } from '@/lib/discover/types'

export const dynamic = 'force-dynamic'

type SearchParams = Record<string, string | string[] | undefined>

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? ''
}

const PRICE_SOURCE_LABEL: Record<string, string> = {
  editorial: 'FIBI editorial estimate',
  official_site: 'checked on the official site',
  community_verified: 'community verified',
  provider: 'partner listing',
}

function formatVerifiedDate(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function getSiteUrl(): string {
  if (typeof process !== 'undefined') {
    if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '')
    if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`.replace(/\/+$/, '')
  }
  return 'https://fibi.world'
}

const CATEGORY_TITLE_PHRASE: Record<string, string> = {
  day_out: 'a day out worth planning',
  attraction: 'an attraction worth planning',
  restaurant: 'a food spot worth saving',
  activity: 'an activity worth planning',
  event: 'an event worth planning',
  festival: 'a festival worth planning',
  concert: 'a concert worth planning',
  sport: 'a match day worth planning',
  weekend_break: 'a weekend worth planning',
  holiday: 'a trip worth planning',
  experience: 'an experience worth planning',
}

function schemaTypeForCategory(category: string): string {
  switch (category) {
    case 'restaurant':
      return 'FoodEstablishment'
    case 'event':
    case 'festival':
    case 'concert':
    case 'sport':
      return 'Event'
    case 'weekend_break':
    case 'holiday':
      return 'TouristTrip'
    default:
      return 'TouristAttraction'
  }
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<SearchParams>
}): Promise<Metadata> {
  const { id } = await params
  const sp = await searchParams
  const lookup = await getPublishedExperienceDetail(id)
  if (!lookup) return { title: 'Not found' }
  const { item } = lookup
  const slug = lookup.canonicalSlug || item.slug || item.id
  const phrase = CATEGORY_TITLE_PHRASE[item.category] || 'worth planning'
  const personalised = Boolean(
    one(sp.from) || one(sp.budget) || one(sp.mpg) || one(sp.fuel) || one(sp.adults) || one(sp.children)
  )
  return {
    title: `${item.title}, ${item.where}: ${phrase}`,
    description: `${item.summary} Save it on FIBI, plan the visit, and see a personalised estimate when you are ready.`,
    alternates: { canonical: `${getSiteUrl()}/discover/${slug}` },
    robots: personalised ? { index: false, follow: true } : { index: true, follow: true },
  }
}

export default async function ExperiencePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<SearchParams>
}) {
  const { id } = await params
  const sp = await searchParams
  const occurrenceParam = one(sp.occurrence) || null
  const lookup = await getPublishedExperienceDetail(id, { occurrenceId: occurrenceParam })
  if (!lookup) notFound()

  if (lookup.matchedByUuid && lookup.canonicalSlug && lookup.canonicalSlug !== id) {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(sp)) {
      const val = one(v)
      if (val) qs.set(k, val)
    }
    redirect(`/discover/${lookup.canonicalSlug}${qs.toString() ? `?${qs.toString()}` : ''}`)
  }

  const { item, venueItem, venueChildEvents } = lookup

  const query = await parseDiscoverQuery(sp)
  if (query.adults + query.childAges.length < 1) query.adults = 1
  const located = query.origin != null
  const result = priceItem(item, query)
  let options = [result.best, ...result.alternatives].map((o) => ({ mode: o.mode, input: o.input }))

  // Soft launch: when Google Routes is on, replace the car estimate with a live one-way distance.
  if (located && query.origin) {
    const live = await estimateRoute({
      origin: query.origin,
      destination: { lat: item.lat, lng: item.lng },
      originLabel: query.originLabel,
      destinationLabel: item.title,
      mode: 'car',
    })
    if (live?.source === 'google_routes') {
      const oneWayMiles = Math.round(metresToMiles(live.distanceMetres) * 10) / 10
      options = options.map((o) =>
        o.mode === 'car'
          ? {
              ...o,
              input: {
                ...o.input,
                distanceMiles: oneWayMiles,
                distanceIsReturn: false,
                routeSource: 'google_routes',
                fieldStatus: { ...o.input.fieldStatus, travel: 'calculated' },
              },
            }
          : o
      )
    }
  }

  const back = new URLSearchParams()
  for (const key of ['from', 'when', 'adults', 'children', 'budget']) {
    const v = one(sp[key])
    if (v) back.set(key, v)
  }
  const backHref = `/discover${back.toString() ? `?${back.toString()}` : ''}`

  const carryForOccurrence = (occId: string | null) => {
    const next = new URLSearchParams()
    for (const key of ['from', 'when', 'adults', 'children', 'budget', 'mpg', 'fuel']) {
      const v = one(sp[key])
      if (v) next.set(key, v)
    }
    if (occId) next.set('occurrence', occId)
    const str = next.toString()
    return `/discover/${item.slug || item.id}${str ? `?${str}` : ''}`
  }

  const fromPhrase =
    query.originSource === 'profile'
      ? `from your home (${query.originLabel})`
      : `from ${query.originLabel}`
  const basis = located
    ? `Starting figures are estimates for ${query.adults} adult${query.adults === 1 ? '' : 's'}${
        query.childAges.length ? ` and ${query.childAges.length} child${query.childAges.length === 1 ? '' : 'ren'}` : ''
      } ${fromPhrase}. Change Where from if you are starting somewhere else. ${item.priceNote}`
    : `Add a starting point when you are ready to estimate the journey. You can also type the miles yourself. ${item.priceNote}`

  const verifiedDate = formatVerifiedDate(item.priceVerifiedAt)
  const suggestedBy = await getPublishedSuggestedByCredit(item.experienceId)
  const activeOccurrences = (item.occurrences ?? []).filter((o) => o.status !== 'cancelled')
  const siteUrl = getSiteUrl()
  const pageUrl = `${siteUrl}/discover/${item.slug || item.id}`
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': schemaTypeForCategory(item.category),
    name: item.title,
    description: item.summary,
    url: pageUrl,
    ...(item.officialUrl ? { sameAs: item.officialUrl } : {}),
    ...(item.lat != null && item.lng != null
      ? {
          geo: {
            '@type': 'GeoCoordinates',
            latitude: item.lat,
            longitude: item.lng,
          },
        }
      : {}),
    address: {
      '@type': 'PostalAddress',
      addressLocality: item.where,
      addressCountry: 'GB',
    },
    isPartOf: {
      '@type': 'WebSite',
      name: 'FIBI',
      url: siteUrl,
    },
  }

  return (
    <div className="bg-aurora">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <div className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-8 pb-8">
        <Link href={backHref} className="text-sm text-sky-300 hover:text-sky-200">
          ← Back to Discover
        </Link>

        <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
          <div>
            <p className="text-sm font-medium text-sky-300">{CATEGORY_LABELS[item.category]}</p>
            <h1 className="mt-2 text-[32px] sm:text-[44px] leading-[1.08] font-semibold tracking-[-0.03em]">{item.title}</h1>
            <p className="mt-2 text-mist-muted">
              {item.where} · {item.nights === 0 ? 'Day trip' : `${item.nights} night${item.nights === 1 ? '' : 's'}`}
              {located && result.distance
                ? ` · about ${Math.round(result.distance.roadMiles)} miles, ${formatDuration(result.distance.driveMinutes)} each way by car`
                : ''}
            </p>

            {venueItem ? (
              <p className="mt-2 text-sm text-mist-muted">
                Held at{' '}
                <Link href={`/discover/${venueItem.slug}`} className="text-sky-300 hover:text-sky-200 underline-offset-2 hover:underline">
                  {venueItem.name}
                </Link>
              </p>
            ) : null}

            <ExperienceMediaGallery media={item.media} title={item.title} />

            <p className="mt-4 text-lg text-mist-muted">{item.summary}</p>
            {item.description && item.description !== item.summary ? (
              <p className="mt-3 text-sm leading-relaxed text-mist-muted whitespace-pre-line">{item.description}</p>
            ) : null}

            {activeOccurrences.length > 0 ? (
              <div className="mt-6 rounded-2xl border border-night-700 bg-night-800/80 p-4">
                <p className="text-xs font-medium uppercase tracking-[0.11em] text-mist-faint">Dates and runs</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {activeOccurrences.map((occ) => {
                    const selected = item.occurrenceId === occ.id
                    const label = occ.label
                      ? `${occ.label} (${occ.start_date})`
                      : occ.end_date && occ.end_date !== occ.start_date
                        ? `${occ.start_date} to ${occ.end_date}`
                        : occ.start_date
                    return (
                      <Link
                        key={occ.id}
                        href={carryForOccurrence(occ.id)}
                        className={`inline-flex items-center h-9 px-3.5 rounded-full border text-xs font-medium transition-colors ${
                          selected
                            ? 'bg-sky-400 text-night-950 border-sky-400'
                            : 'border-night-600 text-mist hover:bg-night-700'
                        }`}
                      >
                        {label}
                        {occ.status === 'sold_out' ? ' · Sold out' : ''}
                      </Link>
                    )
                  })}
                </div>
              </div>
            ) : null}

            <dl className="mt-6 space-y-3 text-sm">
              <div>
                <dt className="text-mist-faint">When</dt>
                <dd className="text-mist">{describeSchedule(item)}</dd>
              </div>
              <div>
                <dt className="text-mist-faint">What the prices cover</dt>
                <dd className="text-mist">{item.priceNote}</dd>
              </div>
              {(item.priceSource || verifiedDate) ? (
                <div>
                  <dt className="text-mist-faint">Price source</dt>
                  <dd className="text-mist">
                    {item.priceSource ? (PRICE_SOURCE_LABEL[item.priceSource] ?? item.priceSource) : 'Editorial estimate'}
                    {verifiedDate ? ` · last checked ${verifiedDate}` : ''}
                  </dd>
                </div>
              ) : null}
              {item.sourceAttribution ? (
                <div>
                  <dt className="text-mist-faint">Source</dt>
                  <dd className="text-mist">{item.sourceAttribution}</dd>
                </div>
              ) : null}
              {suggestedBy ? (
                <div>
                  <dt className="text-mist-faint">Suggested by</dt>
                  <dd className="text-mist">{suggestedBy}</dd>
                </div>
              ) : null}
            </dl>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {item.officialUrl ? (
                <a
                  href={item.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center h-11 px-5 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-700 transition-colors"
                >
                  Check the official site
                </a>
              ) : null}
              {item.affiliateGoHref ? (
                <a
                  href={item.affiliateGoHref}
                  target="_blank"
                  rel="sponsored noopener noreferrer"
                  className="inline-flex items-center h-11 px-5 rounded-full bg-night-800 border border-sky-400/40 text-sm font-medium text-sky-300 hover:bg-night-700 transition-colors"
                >
                  Book with partner
                </a>
              ) : item.bookingUrl && item.bookingUrl !== item.officialUrl ? (
                <a
                  href={item.bookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center h-11 px-5 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-700 transition-colors"
                >
                  Booking page
                </a>
              ) : null}
            </div>

            {item.hasAffiliateLink || item.affiliateGoHref ? (
              <p className="mt-3 text-xs text-mist-faint">
                {item.affiliateDisclosureLabel ||
                  'Fibi may earn a small commission if you book through a partner link, at no extra cost to you. Partner links never change how places are ranked.'}
              </p>
            ) : null}

            <p className="mt-3 text-xs text-mist-faint">
              FIBI prices are rounded estimates, not live quotes. Confirm the price on the official site before you book.
            </p>

            {venueChildEvents && venueChildEvents.length > 0 ? (
              <div className="mt-8 rounded-2xl border border-night-700 bg-night-800 p-4 sm:p-5">
                <h2 className="text-base font-semibold">Events at this venue</h2>
                <p className="mt-1 text-xs text-mist-muted">
                  Separate events held here, each priced on its own.
                </p>
                <ul className="mt-3 space-y-2 text-sm">
                  {venueChildEvents.map((ev) => (
                    <li key={ev.id} className="flex items-baseline justify-between gap-2">
                      <Link href={`/discover/${ev.slug}`} className="text-sky-300 hover:text-sky-200 hover:underline">
                        {ev.name}
                      </Link>
                      {ev.startDate ? <span className="text-xs text-mist-faint">{ev.startDate}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {!located ? (
              <div className="mt-8 rounded-2xl border border-night-700 bg-night-800 p-4 sm:p-5">
                <h2 className="text-base font-semibold">Ready to plan this experience?</h2>
                <p className="mt-1 mb-4 text-sm text-mist-muted">
                  Add an optional starting point to estimate the journey. You can still browse without it.
                </p>
                <DiscoverSearch
                  action={`/discover/${item.slug || item.id}`}
                  defaults={{ ...EMPTY_DEFAULTS, adults: query.adults }}
                  submitLabel="Plan this experience"
                  compact
                  idPrefix="item"
                />
              </div>
            ) : null}
          </div>

          <ExperienceCostPanel item={item} options={options} basisNote={basis} />
        </div>
      </div>
    </div>
  )
}
