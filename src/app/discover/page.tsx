import Link from 'next/link'
import DiscoverSearch from '@/components/DiscoverSearch'
import { EMPTY_DEFAULTS, type DiscoverSearchDefaults } from '@/lib/discover/search-defaults'
import ExperienceCard from '@/components/ExperienceCard'
import { formatGbpWhole } from '@/lib/costing/currency'
import { runDiscover } from '@/lib/discover/parse'
import type { DiscoverResult } from '@/lib/discover/types'
import { listApprovedDirectoryBoards } from '@/lib/experiences/repository'

export const dynamic = 'force-dynamic'

type SearchParams = Record<string, string | string[] | undefined>

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? ''
}

/** Keep who, where, when and budget when moving to a single experience. */
function carryParams(sp: SearchParams): string {
  const out = new URLSearchParams()
  for (const key of ['from', 'when', 'adults', 'children', 'budget', 'mpg', 'fuel']) {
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

function Group({
  title,
  hint,
  results,
  hrefFor,
  hasOrigin,
}: {
  title: string
  hint?: string
  results: DiscoverResult[]
  hrefFor: (id: string) => string
  hasOrigin: boolean
}) {
  if (results.length === 0) return null
  return (
    <section className="mt-10" aria-label={title}>
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
          {title} <span className="text-mist-faint font-normal text-base">{results.length}</span>
        </h2>
        {hint ? <p className="text-sm text-mist-muted">{hint}</p> : null}
      </div>
      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {results.map((r) => (
          <ExperienceCard key={r.item.id} result={r} detailHref={hrefFor(r.item.id)} hasOrigin={hasOrigin} />
        ))}
      </div>
    </section>
  )
}

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams
  const [response, approvedBoards] = await Promise.all([
    runDiscover(sp),
    listApprovedDirectoryBoards(),
  ])
  const { query, results, located, hiddenByDate } = response
  const featuredBoards = approvedBoards.slice(0, 3)
  const carry = carryParams(sp)
  const hrefFor = (id: string) => `/discover/${id}${carry}`

  const defaults: DiscoverSearchDefaults = {
    ...EMPTY_DEFAULTS,
    from: one(sp.from),
    when: one(sp.when) || 'any',
    adults: query.adults,
    children: query.childAges.join(','),
    budget: one(sp.budget),
    category: one(sp.category),
    stay: one(sp.stay) || 'any',
    miles: one(sp.miles),
    hours: one(sp.hours),
  }

  const budgetSet = query.budgetPence != null
  const grouped = located && budgetSet
  const fits = results.filter((r) => r.verdict === 'fits')
  const borderline = results.filter((r) => r.verdict === 'borderline')
  const might = results.filter((r) => r.verdict === 'might_fit')
  const over = results.filter((r) => r.verdict === 'over')

  return (
    <div className="bg-aurora">
      <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14">
        <p className="text-sm font-medium text-sky-300">Discover</p>
        <h1 className="mt-2 text-[34px] sm:text-[48px] leading-[1.08] font-semibold tracking-[-0.03em]">
          What can I afford?
        </h1>
        <p className="mt-3 max-w-2xl text-base sm:text-lg text-mist-muted">
          Tell us where you are starting from, who is coming and your budget. We will show things worth doing, and
          roughly what each one costs you.
        </p>

        <div className="mt-6 rounded-2xl border border-night-700 bg-night-800/80 p-4 sm:p-6 shadow-soft-lg">
          <DiscoverSearch defaults={defaults} idPrefix="page" />
        </div>
      </section>

      <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pb-6" aria-live="polite">
        {!located && query.originLabel ? (
          <p className="mt-8 rounded-xl border border-night-700 bg-night-800 p-4 text-sm text-mist-muted" role="status">
            We couldn&apos;t find &ldquo;{query.originLabel}&rdquo;. Try a postcode such as SO50 5AA, or a town.
          </p>
        ) : null}

        {located ? (
          <p className="mt-8 text-sm text-mist-muted" data-testid="search-summary">
            From <span className="text-mist font-medium">{query.originLabel}</span> ·{' '}
            {partyText(query.adults, query.childAges)}
            {budgetSet ? (
              <>
                {' '}
                · budget <span className="text-mist font-medium">{formatGbpWhole(query.budgetPence!)}</span>
              </>
            ) : null}
          </p>
        ) : (
          <p className="mt-8 text-sm text-mist-muted">
            Browsing {results.length} experiences. Add a starting point above to see what each one would cost you.
          </p>
        )}

        {grouped ? (
          <>
            <Group
              title="Within your budget"
              hint="Even the top of the range fits."
              results={fits}
              hrefFor={hrefFor}
              hasOrigin={located}
            />
            <Group
              title="Close to your budget"
              hint="The low end fits. The high end does not."
              results={borderline}
              hrefFor={hrefFor}
              hasOrigin={located}
            />
            <Group
              title="Might fit, but a price is missing"
              hint="We will not guess. Add the missing price to find out."
              results={might}
              hrefFor={hrefFor}
              hasOrigin={located}
            />
            {over.length > 0 ? (
              <details className="mt-10">
                <summary className="cursor-pointer text-sm text-sky-300 select-none">
                  Show {over.length} over your budget
                </summary>
                <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {over.map((r) => (
                    <ExperienceCard key={r.item.id} result={r} detailHref={hrefFor(r.item.id)} hasOrigin={located} />
                  ))}
                </div>
              </details>
            ) : null}
            {results.length === 0 ? (
              <p className="mt-10 text-mist-muted">Nothing matches those filters yet. Try a wider search.</p>
            ) : null}
          </>
        ) : (
          <Group
            title={located ? 'Things to do, cheapest first' : 'Popular experiences'}
            results={results}
            hrefFor={hrefFor}
            hasOrigin={located}
          />
        )}

        {hiddenByDate > 0 ? (
          <p className="mt-8 text-sm text-mist-faint">
            {hiddenByDate} recurring {hiddenByDate === 1 ? 'experience is' : 'experiences are'} not running in the month you
            chose.
          </p>
        ) : null}

        {featuredBoards.length > 0 ? (
          <section className="mt-14" aria-label="Community collections">
            <div className="flex items-baseline justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
                  Community collections
                </h2>
                <p className="text-sm text-mist-muted mt-0.5">
                  Reviewed trip boards shared by fellow travellers.
                </p>
              </div>
              <Link href="/collections" className="text-sm text-sky-300 hover:text-sky-200">
                See all collections →
              </Link>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {featuredBoards.map((board) => (
                <Link
                  key={board.id}
                  href={`/board/${board.public_slug}`}
                  className="rounded-2xl border border-night-700 bg-night-800/80 p-5 hover:border-sky-400/50 transition-colors flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="text-xs text-mist-faint">
                      {board.place_count} {board.place_count === 1 ? 'place' : 'places'}
                      {board.primary_city ? ` · ${board.primary_city}` : ''}
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-mist">{board.name}</h3>
                    {board.public_description ? (
                      <p className="mt-1 text-xs text-mist-muted line-clamp-2">
                        {board.public_description}
                      </p>
                    ) : null}
                  </div>
                  <p className="text-xs text-mist-faint">By {board.author_name}</p>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-night-700/80 bg-night-900/60 px-5 py-4 text-sm">
          <p className="text-mist-muted">
            Know a place or event that belongs in Discover?
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/collections" className="text-sky-300 hover:text-sky-200">
              Browse collections
            </Link>
            <Link
              href="/discover/submit"
              className="inline-flex items-center h-9 px-4 rounded-full border border-night-600 text-xs font-medium text-mist hover:bg-night-800 transition-colors"
            >
              Suggest a place
            </Link>
          </div>
        </div>

        <div className="mt-10 rounded-2xl border border-night-700 bg-night-800 p-6 sm:p-8 text-center">
          <h2 className="text-2xl font-semibold tracking-tight">Found something you love?</h2>
          <p className="mt-2 text-mist-muted">Save it, check the cost, then plan it. Free to start.</p>
          <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/signup"
              className="inline-flex items-center h-12 px-7 rounded-full bg-sky-400 text-night-950 text-base font-medium hover:bg-sky-300 transition"
            >
              Join free
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center h-12 px-6 rounded-full text-base font-medium text-mist hover:bg-night-700 transition-colors"
            >
              Sign in
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
