import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import DiscoverSearch from '@/components/DiscoverSearch'
import { EMPTY_DEFAULTS } from '@/lib/discover/search-defaults'
import ExperienceCostPanel from '@/components/ExperienceCostPanel'
import { describeSchedule } from '@/components/ExperienceCard'
import { formatDuration } from '@/lib/costing/distance'
import { priceItem } from '@/lib/discover/afford'
import { getCatalogueItem } from '@/lib/discover/catalogue'
import { parseDiscoverQuery } from '@/lib/discover/parse'
import { CATEGORY_LABELS } from '@/lib/discover/types'

export const dynamic = 'force-dynamic'

type SearchParams = Record<string, string | string[] | undefined>

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const item = getCatalogueItem(id)
  if (!item) return { title: 'Not found' }
  return {
    title: `${item.title}: what would it cost?`,
    description: `${item.summary} Work out roughly what it would cost from where you live.`,
  }
}

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? ''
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
  const item = getCatalogueItem(id)
  if (!item) notFound()

  const query = await parseDiscoverQuery(sp)
  if (query.adults + query.childAges.length < 1) query.adults = 1
  const located = query.origin != null
  const result = priceItem(item, query)
  const options = [result.best, ...result.alternatives].map((o) => ({ mode: o.mode, input: o.input }))

  const back = new URLSearchParams()
  for (const key of ['from', 'when', 'adults', 'children', 'budget']) {
    const v = one(sp[key])
    if (v) back.set(key, v)
  }
  const backHref = `/discover${back.toString() ? `?${back.toString()}` : ''}`

  const basis = located
    ? `Starting figures are estimates for ${query.adults} adult${query.adults === 1 ? '' : 's'}${
        query.childAges.length ? ` and ${query.childAges.length} child${query.childAges.length === 1 ? '' : 'ren'}` : ''
      } from ${query.originLabel}. ${item.priceNote}`
    : `Add where you are starting from to fill in the journey. You can also type the miles yourself. ${item.priceNote}`

  return (
    <div className="bg-aurora">
      <div className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-8 pb-4">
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
            <p className="mt-4 text-lg text-mist-muted">{item.summary}</p>

            <dl className="mt-6 space-y-3 text-sm">
              <div>
                <dt className="text-mist-faint">When</dt>
                <dd className="text-mist">{describeSchedule(item)}</dd>
              </div>
              <div>
                <dt className="text-mist-faint">What the prices cover</dt>
                <dd className="text-mist">{item.priceNote}</dd>
              </div>
            </dl>

            <p className="mt-6">
              <a
                href={item.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center h-11 px-5 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-700 transition-colors"
              >
                Check the official site
              </a>
            </p>
            <p className="mt-3 text-xs text-mist-faint">
              FIBI prices are rounded estimates, not live quotes. Confirm the price on the official site before you book.
            </p>

            {!located ? (
              <div className="mt-8 rounded-2xl border border-night-700 bg-night-800 p-4 sm:p-5">
                <h2 className="text-base font-semibold">Where are you starting from?</h2>
                <p className="mt-1 mb-4 text-sm text-mist-muted">We will estimate the journey and the fuel.</p>
                <DiscoverSearch
                  action={`/discover/${item.id}`}
                  defaults={{ ...EMPTY_DEFAULTS, adults: query.adults }}
                  submitLabel="Work out my cost"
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
