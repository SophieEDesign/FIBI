import Link from 'next/link'
import type { Metadata } from 'next'
import { DiscoverViewBeacon } from '@/components/AnalyticsBeacon'
import CollectionBoardCard from '@/components/CollectionBoardCard'
import { featuredBadgeIds } from '@/lib/discover/board-regions'
import { FilterChip } from '@/components/DiscoverFilterChips'
import DiscoverFilterPanel from '@/components/DiscoverFilterPanel'
import DiscoverHeroMontage from '@/components/DiscoverHeroMontage'
import GuideCardLink from '@/components/guides/GuideCardLink'
import ExperienceCard from '@/components/ExperienceCard'
import { InspirationRail, MoodTile } from '@/components/InspirationRail'
import { formatGbpWhole } from '@/lib/costing/currency'
import { availableInMonth } from '@/lib/discover/afford'
import {
  activeFilters,
  availableCategories,
  currentMonthParam,
  DISCOVER_PARAMS,
  discoverHref,
  isAdultsOnlyExperience,
  isFamilyExperience,
  isFreeExperience,
  listPlaceOptions,
  QUICK_FILTER_PARAMS,
} from '@/lib/discover/quick-filters'
import { isCuratedDiscoverRegion } from '@/lib/discover/regions'
import { loadSavedRows, savedChecker } from '@/lib/discover/saved-state'
import { listPublishedGuides } from '@/lib/travel-guides'
import { MOOD_TILES } from '@/lib/discover/editorial-images'
import {
  markUsed,
  pickEvents,
  pickFibiPicks,
  pickFoodDrink,
  pickForKids,
  pickFreeThings,
  pickNearOrPopular,
  pickPlacesToStay,
  pickRecentlyAdded,
  pickWorthTheJourney,
  withoutIds,
} from '@/lib/discover/rails'
import { listExperienceDestinationHubs } from '@/lib/discover/destinations'
import { EMPTY_DEFAULTS, quickFilterDefaults, type DiscoverSearchDefaults } from '@/lib/discover/search-defaults'
import { runDiscover } from '@/lib/discover/parse'
import { CATEGORY_LABELS, type CatalogueItem, type DiscoverResult } from '@/lib/discover/types'
import { listApprovedDirectoryBoards } from '@/lib/experiences/repository'

export const dynamic = 'force-dynamic'

type SearchParams = Record<string, string | string[] | undefined>

const DISCOVER_INTENTS = [
  { key: 'days-out', label: 'Days out', param: 'category', value: 'day_out' },
  { key: 'festivals', label: 'Festivals', param: 'category', value: 'festival' },
  { key: 'food-drink', label: CATEGORY_LABELS.restaurant, param: 'category', value: 'restaurant' },
  { key: 'getaways', label: 'Getaways', param: 'stay', value: 'overnight' },
  { key: 'places-to-stay', label: 'Places to stay', param: 'category', value: 'places_to_stay' },
  { key: 'adventure', label: 'Adventure', param: 'category', value: 'activity' },
  { key: 'hidden-gems', label: 'Hidden gems', href: '/travel-guides' },
] as const

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? ''
}

function getSiteUrl(): string {
  if (typeof process !== 'undefined') {
    if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
    if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  }
  return 'https://fibi.world'
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}): Promise<Metadata> {
  const sp = await searchParams
  const personalised = Boolean(
    one(sp.from) ||
      one(sp.budget) ||
      one(sp.mpg) ||
      one(sp.fuel) ||
      one(sp.adults) ||
      one(sp.children) ||
      QUICK_FILTER_PARAMS.some((key) => one(sp[key]))
  )
  const siteUrl = getSiteUrl()
  return {
    title: 'Discover experiences',
    description: 'Browse days out, events, hidden gems and weekends worth doing. Filters are optional.',
    alternates: { canonical: `${siteUrl}/discover` },
    robots: personalised ? { index: false, follow: true } : { index: true, follow: true },
  }
}

function carryParams(sp: SearchParams): string {
  const out = new URLSearchParams()
  for (const key of DISCOVER_PARAMS) {
    const value = one(sp[key])
    if (value) out.set(key, value)
  }
  const text = out.toString()
  return text ? `?${text}` : ''
}

function partyText(adults: number, childAges: number[]): string {
  const a = adults === 1 ? '1 adult' : `${adults} adults`
  if (childAges.length === 0) return adults === 0 ? 'No one yet' : a
  const c = childAges.length === 1 ? '1 child' : `${childAges.length} children`
  return adults === 0 ? c : `${a}, ${c}`
}

function Section({
  title,
  subtitle,
  results,
  hrefFor,
  hasOrigin,
  isSaved,
  featuredFirst = false,
}: {
  title: string
  subtitle?: string
  results: DiscoverResult[]
  hrefFor: (id: string) => string
  hasOrigin: boolean
  isSaved: (item: CatalogueItem) => boolean
  featuredFirst?: boolean
}) {
  if (results.length === 0) return null
  return (
    <section className="mt-12 sm:mt-16" aria-label={title}>
      <div className="mb-5">
        <h2 className="text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em] leading-tight">{title}</h2>
        {subtitle ? <p className="mt-1.5 text-mist-muted">{subtitle}</p> : null}
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {results.map((r, index) => (
          <ExperienceCard
            key={r.item.id}
            result={r}
            detailHref={hrefFor(r.item.id)}
            hasOrigin={hasOrigin}
            featured={featuredFirst && index === 0}
            initiallySaved={isSaved(r.item)}
          />
        ))}
      </div>
    </section>
  )
}

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams
  const [response, approvedBoards, destinationHubs, guides, savedRows] = await Promise.all([
    runDiscover(sp, { withCatalogue: true }),
    listApprovedDirectoryBoards(),
    listExperienceDestinationHubs().catch(() => []),
    listPublishedGuides({ limit: 3 }).catch(() => []),
    loadSavedRows(),
  ])
  const catalogue = response.catalogue ?? []
  const isSaved = savedChecker(savedRows, catalogue)
  const now = new Date()
  const places = listPlaceOptions(catalogue)
  const pills = activeFilters(sp, places)
  const quick = quickFilterDefaults((key) => one(sp[key]))
  const hasQuickFilters = Boolean(quick.free || quick.family || quick.adultsOnly || quick.place || quick.season)
  const { query, results, located, hiddenByDate } = response
  const featuredBoards = approvedBoards.slice(0, 3)
  const featuredBadges = featuredBadgeIds(featuredBoards)
  const hubSlugs = new Set(destinationHubs.map((hub) => hub.slug))
  const browsePlaces = places.filter((place) => isCuratedDiscoverRegion(place.slug)).slice(0, 10)
  const monthNumber = now.getUTCMonth() + 1
  const chipFilters = {
    categories: availableCategories(catalogue),
    places,
    showFree: catalogue.some(isFreeExperience),
    showFamily: catalogue.some(isFamilyExperience),
    showAdultsOnly: catalogue.some(isAdultsOnlyExperience),
    thisMonth: catalogue.some((item) => availableInMonth(item, monthNumber)) ? currentMonthParam(now) : null,
  }
  const carry = carryParams(sp)
  const hrefFor = (id: string) => `/discover/${id}${carry}`
  const stayFilter = one(sp.stay)
  const whenFilter = one(sp.when)
  const hasPanelFilters = Boolean(
    one(sp.from) ||
      one(sp.budget) ||
      one(sp.category) ||
      (stayFilter && stayFilter !== 'any') ||
      one(sp.miles) ||
      one(sp.hours) ||
      one(sp.q) ||
      (whenFilter && whenFilter !== 'any')
  )
  const hasFilters = hasPanelFilters || hasQuickFilters
  // Quick chips alone leave the full filter panel closed.
  const openPanel = Boolean(
    one(sp.from) ||
      one(sp.budget) ||
      (stayFilter && stayFilter !== 'any') ||
      one(sp.miles) ||
      one(sp.hours) ||
      one(sp.q) ||
      (whenFilter && whenFilter !== 'any' && whenFilter !== currentMonthParam(now))
  )

  const defaults: DiscoverSearchDefaults = {
    ...EMPTY_DEFAULTS,
    from: one(sp.from),
    when: whenFilter || 'any',
    adults: query.adults,
    children: query.childAges.join(','),
    budget: one(sp.budget),
    category: one(sp.category),
    stay: stayFilter || 'any',
    miles: one(sp.miles),
    hours: one(sp.hours),
    q: one(sp.q),
    mpg: one(sp.mpg),
    fuel: one(sp.fuel),
    ...quick,
  }

  const emptyState = (
    <div className="mt-10 rounded-[22px] border border-night-700 bg-night-800/80 p-6 sm:p-8">
      <p className="text-lg font-medium text-mist">Nothing matches those filters yet.</p>
      <p className="mt-1.5 text-sm text-mist-muted">Try fewer filters, or start again with one of these.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link
          href="/discover"
          className="inline-flex h-9 items-center rounded-full bg-sky-400 px-4 text-[13px] font-medium text-night-950 hover:bg-sky-300 transition-colors"
        >
          Clear filters
        </Link>
        {availableCategories(catalogue).map((c) => (
          <FilterChip key={c} href={`/discover?category=${c}`} label={CATEGORY_LABELS[c]} />
        ))}
      </div>
    </div>
  )

  const budgetSet = query.budgetPence != null
  const grouped = located && budgetSet
  const fits = results.filter((r) => r.verdict === 'fits')
  const borderline = results.filter((r) => r.verdict === 'borderline')
  const might = results.filter((r) => r.verdict === 'might_fit')
  const over = results.filter((r) => r.verdict === 'over')

  const used = new Set<string>()
  const fibiPicks = pickFibiPicks(results, 6)
  markUsed(used, fibiPicks)
  const recentlyAdded = withoutIds(pickRecentlyAdded(results, 6), used)
  markUsed(used, recentlyAdded)
  const nearOrPopular = withoutIds(pickNearOrPopular(results, located, 6), used)
  markUsed(used, nearOrPopular)
  const events = withoutIds(pickEvents(results, 6), used)
  markUsed(used, events)
  const worthJourney = withoutIds(pickWorthTheJourney(results, 6), used)
  markUsed(used, worthJourney)
  const foodDrink = withoutIds(pickFoodDrink(results, 6), used)
  markUsed(used, foodDrink)
  const placesToStay = withoutIds(pickPlacesToStay(results, 6), used)
  markUsed(used, placesToStay)
  const forKids = withoutIds(pickForKids(results, 6), used)
  markUsed(used, forKids)
  const freeThings = withoutIds(pickFreeThings(results, 6), used)

  return (
    <div className="bg-night-950 min-h-screen overflow-x-hidden">
      <DiscoverViewBeacon />
      <section className="relative overflow-hidden">
        <div className="relative min-h-[280px] sm:min-h-[360px]">
          <DiscoverHeroMontage />
          <div className="relative z-10 max-w-[1180px] mx-auto px-5 sm:px-8 pt-12 sm:pt-20 pb-8 sm:pb-12 flex flex-col justify-end min-h-[280px] sm:min-h-[360px]">
            <p className="text-sm font-medium text-sky-300">Discover</p>
            <h1 className="mt-2 max-w-3xl text-[36px] sm:text-[56px] leading-[1.05] font-semibold tracking-[-0.03em] text-mist drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)]">
              What would you love to do?
            </h1>
            <p className="mt-3 max-w-2xl text-base sm:text-lg text-mist">
              Find your next favourite place.
            </p>
            <nav
              aria-label="Browse by intent"
              className="-mx-5 mt-6 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
            >
              {DISCOVER_INTENTS.map((chip) => {
                const active = 'href' in chip ? false : one(sp[chip.param]) === chip.value
                const href =
                  'href' in chip
                    ? chip.href
                    : discoverHref(sp, { [chip.param]: active ? null : chip.value })
                return (
                  <Link
                    key={chip.key}
                    href={href}
                    scroll={false}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-medium backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-night-950 sm:min-h-9 ${
                      active
                        ? 'border-sky-400 bg-sky-400 text-night-950'
                        : 'border-white/15 bg-night-950/55 text-mist hover:border-sky-400/50 hover:bg-night-900/70'
                    }`}
                  >
                    {active ? <span className="mr-1.5" aria-hidden>✓</span> : null}
                    {chip.label}
                  </Link>
                )
              })}
            </nav>
          </div>
        </div>
      </section>

      <div className="max-w-[1180px] mx-auto px-5 sm:px-8 relative z-10">
        <div className="space-y-3 pt-4">
          <DiscoverFilterPanel
            key={carry}
            defaults={defaults}
            openOnDesktop={openPanel}
            activeCount={pills.length}
            chipFilters={chipFilters}
          />
          {pills.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2" aria-label="Active filters" role="group">
              {pills.map((pill) => (
                <Link
                  key={pill.key}
                  href={pill.href}
                  scroll={false}
                  aria-label={`Remove filter: ${pill.label}`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-sky-400/40 bg-night-800 px-3 text-xs font-medium text-sky-300 hover:bg-night-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 md:min-h-8"
                >
                  {pill.label}
                  <span aria-hidden>×</span>
                </Link>
              ))}
              <Link href="/discover" scroll={false} className="px-1 text-xs font-medium text-mist-muted hover:text-mist">
                Clear all
              </Link>
            </div>
          ) : null}
        </div>
      </div>

      <div className="pt-8 sm:pt-10">
        <InspirationRail title="What's your mood?" subtitle="Jump straight into a feeling.">
          {MOOD_TILES.map((mood) => (
            <MoodTile key={mood.id} href={mood.href} title={mood.title} image={mood.image} />
          ))}
        </InspirationRail>
      </div>

      <section className="max-w-[1180px] mx-auto px-5 sm:px-8 pb-16" aria-live="polite">
        {!located && query.originLabel ? (
          <p className="mt-8 rounded-xl border border-night-700 bg-night-800 p-4 text-sm text-mist-muted" role="status">
            We couldn&apos;t find &ldquo;{query.originLabel}&rdquo;. Try a postcode such as SO50 5AA, or a town.
          </p>
        ) : null}

        {located ? (
          <p className="mt-8 text-sm text-mist-muted" data-testid="search-summary">
            From <span className="text-mist font-medium">{query.originLabel}</span>
            {query.originSource === 'profile' ? ' (your home)' : ''}
            {' '}
            · {partyText(query.adults, query.childAges)}
            {budgetSet ? (
              <>
                {' '}
                · budget <span className="text-mist font-medium">{formatGbpWhole(query.budgetPence!)}</span>
              </>
            ) : null}
          </p>
        ) : (
          <p className="mt-8 text-sm text-mist-muted">
            Browsing {results.length} experiences. Add a starting point only if you want personalised journey costs.
          </p>
        )}

        {grouped ? (
          <>
            <Section title="Fits your plan" subtitle="Even the top of the estimate fits." results={fits} hrefFor={hrefFor} hasOrigin={located} isSaved={isSaved} featuredFirst />
            <Section title="Close to your plan" subtitle="The low end fits. The high end does not." results={borderline} hrefFor={hrefFor} hasOrigin={located} isSaved={isSaved} />
            <Section title="Almost ready to estimate" subtitle="A figure is still missing." results={might} hrefFor={hrefFor} hasOrigin={located} isSaved={isSaved} />
            {over.length > 0 ? (
              <details className="mt-12">
                <summary className="cursor-pointer text-sm text-sky-300 select-none">Show {over.length} above your budget</summary>
                <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {over.map((r) => (
                    <ExperienceCard key={r.item.id} result={r} detailHref={hrefFor(r.item.id)} hasOrigin={located} initiallySaved={isSaved(r.item)} />
                  ))}
                </div>
              </details>
            ) : null}
            {results.length === 0 ? emptyState : null}
          </>
        ) : hasFilters ? (
          results.length > 0 ? (
            <Section
              title={located ? 'Experiences for you' : 'Matching experiences'}
              results={results}
              hrefFor={hrefFor}
              hasOrigin={located}
              isSaved={isSaved}
              featuredFirst
            />
          ) : (
            emptyState
          )
        ) : (
          <>
            <Section
              title="FIBI Picks"
              subtitle="A calm shortlist of experiences we love right now."
              results={fibiPicks}
              hrefFor={hrefFor}
              hasOrigin={located}
              isSaved={isSaved}
              featuredFirst
            />
            <Section
              title="Recently added"
              subtitle="Fresh finds as they land in the directory."
              results={recentlyAdded}
              hrefFor={hrefFor}
              hasOrigin={located}
              isSaved={isSaved}
            />
            <Section
              title={located ? 'Closer to you' : 'Popular picks'}
              subtitle={
                located
                  ? 'Sorted by journey from your starting point.'
                  : 'Easy inspiration for a day out. Add a starting point only if you want travel estimates.'
              }
              results={nearOrPopular}
              hrefFor={hrefFor}
              hasOrigin={located}
              isSaved={isSaved}
            />
            <Section title="Make some memories" subtitle="Festivals, concerts and events worth planning around." results={events} hrefFor={hrefFor} hasOrigin={located} isSaved={isSaved} />
            <Section title="Worth the journey" subtitle="Weekends and escapes that repay the miles." results={worthJourney} hrefFor={hrefFor} hasOrigin={located} isSaved={isSaved} />
            <Section title="Places to stay" subtitle="Calm bases near the experiences you love." results={placesToStay} hrefFor={hrefFor} hasOrigin={located} isSaved={isSaved} />
            <Section title="Food & drink" subtitle="Markets, meals and places worth tasting." results={foodDrink} hrefFor={hrefFor} hasOrigin={located} isSaved={isSaved} />
            <Section title="Something for the kids" subtitle="Days out that work for mixed ages." results={forKids} hrefFor={hrefFor} hasOrigin={located} isSaved={isSaved} />
            <Section title="Free things to do" subtitle="The experience is the point. Entry costs little or nothing." results={freeThings} hrefFor={hrefFor} hasOrigin={located} isSaved={isSaved} />
          </>
        )}

        {browsePlaces.length > 0 && !hasFilters ? (
          <section className="mt-14" aria-label="Browse by place">
            <h2 className="text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em]">Browse by place</h2>
            <p className="mt-1.5 text-mist-muted">Regions with published experiences.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {browsePlaces.map((place) => (
                <Link
                  key={place.slug}
                  href={hubSlugs.has(place.slug) ? `/discover/in/${place.slug}` : discoverHref({}, { place: place.slug })}
                  className="inline-flex min-h-11 items-center rounded-full border border-night-600 px-3.5 text-sm text-mist hover:border-sky-400/50 md:min-h-9"
                >
                  {place.label}
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {hiddenByDate > 0 ? (
          <p className="mt-8 text-sm text-mist-faint">
            {hiddenByDate} recurring {hiddenByDate === 1 ? 'experience is' : 'experiences are'} not running in the month you chose.
          </p>
        ) : null}

        {featuredBoards.length > 0 ? (
          <section className="mt-16" aria-label="Community collections">
            <div className="flex items-baseline justify-between gap-3 flex-wrap mb-5">
              <div>
                <h2 className="text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em]">Planned for you</h2>
                <p className="text-sm text-mist-muted mt-1 max-w-xl">
                  Ready-made boards — not guides. Open one, then add it to your own plans.
                </p>
              </div>
              <Link href="/collections" className="text-sm text-sky-300 hover:text-sky-200">
                See all →
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featuredBoards.map((board) => (
                <CollectionBoardCard key={board.id} board={board} featured={featuredBadges.has(board.id)} />
              ))}
            </div>
          </section>
        ) : null}

        {guides.length > 0 ? (
          <section className="mt-16" aria-label="Destination guides">
            <div className="flex items-baseline justify-between gap-3 flex-wrap mb-5">
              <div>
                <h2 className="text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em]">Destination guides</h2>
                <p className="text-sm text-mist-muted mt-1 max-w-xl">Longer reads for places worth knowing.</p>
              </div>
              <Link href="/travel-guides" className="text-sm text-sky-300 hover:text-sky-200">
                See all guides →
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {guides.slice(0, 3).map((guide) => (
                <GuideCardLink key={guide.id} guide={guide} />
              ))}
            </div>
          </section>
        ) : null}

        <div className="mt-12 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-night-700/80 bg-night-900/60 px-5 py-4 text-sm">
          <p className="text-mist-muted">Know an experience that belongs in Discover?</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/collections" className="text-sky-300 hover:text-sky-200">
              Browse For you
            </Link>
            <Link
              href="/suggest"
              className="inline-flex items-center h-9 px-4 rounded-full border border-night-600 text-xs font-medium text-mist hover:bg-night-800 transition-colors"
            >
              Suggest an experience
            </Link>
          </div>
        </div>

        <div className="mt-10 rounded-[22px] border border-night-700 overflow-hidden relative min-h-[220px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/editorial/adventure.jpg" alt="A hillside path above the clouds" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-night-950/60" />
          <div className="relative p-6 sm:p-10 text-center">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">Found something you love?</h2>
            <p className="mt-2 text-mist/90">Save it, plan it, then go. Free to start.</p>
            <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center h-12 px-7 rounded-full bg-sky-400 text-night-950 text-base font-medium hover:bg-sky-300 transition"
              >
                Join free
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center h-12 px-6 rounded-full text-base font-medium text-mist hover:bg-night-800/80 transition-colors"
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
