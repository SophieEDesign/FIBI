'use client'

import Link from 'next/link'
import { useState } from 'react'
import CostBreakdownDemo from '@/components/CostBreakdownDemo'
import DiscoverSearch from '@/components/DiscoverSearch'
import { formatGbpWhole } from '@/lib/costing/currency'
import { getCatalogueItem } from '@/lib/discover/catalogue'
import { CATEGORY_LABELS } from '@/lib/discover/types'
import type { GuideCard } from '@/lib/travel-guides-shared'

const JOURNEY = [
  { n: '01', title: 'Discover', body: 'Browse days out, weekends away, festivals and food.' },
  { n: '02', title: 'Save', body: 'Keep what you love, or bring it in from Instagram and TikTok.' },
  { n: '03', title: 'Price', body: 'See roughly what it costs you, from your own front door.' },
  { n: '04', title: 'Plan', body: 'Pick a date, build the day, share it.' },
  { n: '05', title: 'Go', body: 'Head out knowing it fits your budget.' },
]

const TEASER_IDS = ['durdle-door', 'longleat', 'bath-weekend', 'borough-market', 'edinburgh-fringe', 'newquay-surf-lesson']

// Pin positions on the map band (percent of width/height). Sky blues only — matches FIBI throughout.
const PINS: { x: number; y: number; tone: 'sky' | 'sky-deep' }[] = [
  { x: 24, y: 58, tone: 'sky' }, { x: 62, y: 36, tone: 'sky' }, { x: 46, y: 50, tone: 'sky-deep' },
  { x: 12, y: 32, tone: 'sky' }, { x: 78, y: 62, tone: 'sky-deep' },
]

/** Filled map pin for the landing map band — FIBI sky only */
function MapPin({ tone }: { tone: 'sky' | 'sky-deep' }) {
  const fill = tone === 'sky-deep' ? '#2E9EE8' : '#58B8F8'
  return (
    <svg className="w-8 h-8 drop-shadow-[0_6px_14px_rgba(46,158,232,0.45)]" viewBox="0 0 24 24" aria-hidden>
      <path fill={fill} stroke="#FFFFFF" strokeWidth={1.75} d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" />
      <circle cx="12" cy="10" r="2.5" fill="#FFFFFF" />
    </svg>
  )
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="FIBI home">
      <img src="/fibi-mark.png" alt="" className="h-7 w-auto" />
      <span className="text-[16px] font-semibold tracking-[0.11em] text-mist">FIBI</span>
    </Link>
  )
}

export default function LandingPage({ guides = [] }: { guides?: GuideCard[] }) {
  const [mapImageFailed, setMapImageFailed] = useState(false)
  const teasers = TEASER_IDS.map((id) => getCatalogueItem(id)).filter((item): item is NonNullable<typeof item> => Boolean(item))

  return (
    <div className="min-h-screen bg-night-950 text-mist">
      <header className="sticky top-0 z-20 bg-night-950/70 backdrop-blur-xl backdrop-saturate-150">
        <div className="max-w-[1120px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <Logo />
          <nav className="flex items-center gap-1 sm:gap-2 shrink-0" aria-label="Main">
            <Link href="/discover" className="hidden sm:inline-flex px-4 h-10 items-center rounded-full text-sm font-medium text-mist hover:bg-night-800 transition-colors">
              Discover
            </Link>
            <Link href="/travel-guides" className="hidden sm:inline-flex px-4 h-10 items-center rounded-full text-sm font-medium text-mist hover:bg-night-800 transition-colors">
              Guides
            </Link>
            <Link href="/login" className="px-3 sm:px-4 h-10 inline-flex items-center rounded-full text-sm font-medium text-mist hover:bg-night-800 transition-colors">
              Sign in
            </Link>
            <Link href="/signup" className="px-4 h-10 inline-flex items-center rounded-full text-sm font-medium bg-sky-400 text-night-950 hover:bg-sky-300 transition-colors">
              Join free
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="bg-aurora">
          <div className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-12 sm:pt-20 pb-4">
            <div className="text-center">
              <h1 className="mx-auto max-w-[940px] text-[40px] sm:text-[56px] lg:text-[64px] leading-[1.06] font-semibold tracking-[-0.032em]">
                Less scrolling. More living.
              </h1>
              <p className="mt-5 mx-auto max-w-2xl text-lg sm:text-xl text-mist-muted">
                Find things worth doing. See what they would cost from your own front door. Plan it, then go.
              </p>
            </div>

            <div id="search" className="mt-9 rounded-2xl border border-night-700 bg-night-800/80 backdrop-blur p-4 sm:p-6 shadow-soft-xl">
              <h2 className="text-lg sm:text-xl font-semibold">What can I afford?</h2>
              <p className="mt-1 mb-5 text-sm text-mist-muted">
                Tell us where you are starting from, who is coming and your budget.
              </p>
              <DiscoverSearch idPrefix="home" prefillFromProfile={false} />
            </div>

            <p className="mt-4 text-center text-sm text-mist-faint">
              No account needed.{' '}
              <Link href="/sample-trip" className="text-sky-300 hover:text-sky-200">
                Or look around a sample trip.
              </Link>
            </p>
          </div>
        </section>

        {/* Journey */}
        <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-16 sm:pt-20" aria-labelledby="journey">
          <h2 id="journey" className="sr-only">
            How FIBI works
          </h2>
          <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
            {JOURNEY.map((s) => (
              <li key={s.n} className="pt-4 border-t border-night-700">
                <span className="font-mono text-sm text-sky-300">{s.n}</span>
                <h3 className="mt-1.5 text-xl font-medium">{s.title}</h3>
                <p className="mt-1.5 text-[15px] text-mist-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Personalised costing */}
        <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-16 sm:pt-24" aria-labelledby="costing">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-sm font-medium text-sky-300">Priced for you</p>
              <h2 id="costing" className="mt-2 text-[30px] sm:text-[40px] leading-[1.1] font-semibold tracking-[-0.02em]">
                Know the cost before you set off.
              </h2>
              <p className="mt-4 text-lg text-mist-muted">
                A day out is more than the ticket. FIBI adds the fuel from your postcode, parking, food, and who is coming,
                children&apos;s ages included. Then it shows the total, and what each person pays.
              </p>
              <ul className="mt-6 space-y-3 text-[15px] text-mist-muted">
                <li>
                  <span className="text-mist font-medium">Calculated</span> from numbers you gave us.
                </li>
                <li>
                  <span className="text-mist font-medium">Estimated</span> as a range, when we are using a typical figure.
                </li>
                <li>
                  <span className="text-mist font-medium">Not priced yet</span> when nobody knows. Never counted as free.
                </li>
              </ul>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="#search"
                  className="inline-flex items-center h-12 px-7 rounded-full bg-sky-400 text-night-950 text-base font-medium hover:bg-sky-300 active:scale-[0.985] transition"
                >
                  Try it with your postcode
                </Link>
                <Link
                  href="/discover"
                  className="inline-flex items-center h-12 px-6 rounded-full text-base font-medium text-mist hover:bg-night-800 transition-colors"
                >
                  Browse everything
                </Link>
              </div>
            </div>
            <CostBreakdownDemo />
          </div>
        </section>

        {/* Discoverable without registration */}
        <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-16 sm:pt-24" aria-labelledby="try">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div>
              <h2 id="try" className="text-[28px] sm:text-[36px] leading-[1.1] font-semibold tracking-[-0.018em]">
                Start with something you love
              </h2>
              <p className="mt-2 text-mist-muted">Open any of these. No account needed.</p>
            </div>
            <Link href="/discover" className="text-sm font-medium text-sky-300 hover:text-sky-200">
              See all experiences →
            </Link>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {teasers.map((item) => (
              <Link
                key={item.id}
                href={`/discover/${item.id}`}
                className="group block rounded-2xl border border-night-700 bg-night-800 p-5 hover:border-sky-400/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-night-900 text-mist">
                    {CATEGORY_LABELS[item.category]}
                  </span>
                  <span className="text-mist-faint">{item.nights === 0 ? 'Day trip' : `${item.nights} night${item.nights === 1 ? '' : 's'}`}</span>
                </div>
                <h3 className="mt-3 text-[17px] font-semibold leading-snug group-hover:text-sky-300">{item.title}</h3>
                <p className="mt-0.5 text-[13px] text-mist-muted">{item.where}</p>
                <p className="mt-2 text-sm text-mist-muted">{item.summary}</p>
                <p className="mt-3 text-xs text-mist-faint">
                  {item.adultTicketPence == null
                    ? 'Ticket price depends on the act'
                    : item.adultTicketPence === 0
                      ? 'Free to enter'
                      : `Adult ticket around ${formatGbpWhole(item.adultTicketPence)} (estimate)`}
                </p>
              </Link>
            ))}
          </div>
        </section>

        {/* Guides */}
        <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-16 sm:pt-24" aria-labelledby="guides">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div>
              <h2 id="guides" className="text-[28px] sm:text-[36px] leading-[1.1] font-semibold tracking-[-0.018em]">
                Guides to read first
              </h2>
              <p className="mt-2 text-mist-muted">Places worth knowing about, written by FIBI.</p>
            </div>
            <Link href="/travel-guides" className="text-sm font-medium text-sky-300 hover:text-sky-200">
              All guides →
            </Link>
          </div>
          {guides.length > 0 ? (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {guides.map((g) => (
                <Link
                  key={g.id}
                  href={`/travel-guides/${g.slug}`}
                  className="block overflow-hidden rounded-2xl border border-night-700 bg-night-800 hover:border-sky-400/60 transition-colors"
                >
                  {g.cover_image_url ? (
                    <img src={g.cover_image_url} alt="" className="h-36 w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="h-36 bg-brand-night" aria-hidden />
                  )}
                  <div className="p-5">
                    <p className="text-xs text-mist-faint">{g.destination_name || g.city || g.country}</p>
                    <h3 className="mt-1 text-[17px] font-semibold leading-snug">{g.title}</h3>
                    {g.excerpt ? <p className="mt-2 text-sm text-mist-muted line-clamp-3">{g.excerpt}</p> : null}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <Link
              href="/travel-guides"
              className="mt-6 block rounded-2xl border border-night-700 bg-night-800 p-6 hover:border-sky-400/60 transition-colors"
            >
              <h3 className="text-lg font-semibold">Browse the FIBI guides</h3>
              <p className="mt-1 text-mist-muted">Save the places you love from a guide straight into your own plans.</p>
            </Link>
          )}
        </section>

        {/* Social imports + map */}
        <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-16 sm:pt-24">
          <div className="relative h-[300px] sm:h-[380px] rounded-2xl overflow-hidden border border-night-700 bg-night-800">
            {!mapImageFailed ? (
              <img
                src="/landing/map.jpg"
                alt="Saved places shown as pins on a map"
                className="absolute inset-0 w-full h-full object-cover"
                onError={() => setMapImageFailed(true)}
              />
            ) : (
              <div className="absolute inset-0 bg-brand-night opacity-60" aria-hidden />
            )}
            {PINS.map((pin, i) => (
              <span
                key={i}
                className="absolute -translate-x-1/2 -translate-y-full pointer-events-none"
                style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                aria-hidden
              >
                <MapPin tone={pin.tone} />
              </span>
            ))}
            <div className="absolute left-4 bottom-4 sm:left-6 sm:bottom-6 right-4 sm:right-auto max-w-md px-5 py-3.5 rounded-2xl bg-night-800/75 backdrop-blur-xl backdrop-saturate-150">
              <p className="text-lg font-medium">Already saving things on Instagram or TikTok?</p>
              <p className="text-sm text-mist-muted">
                Share a link to FIBI and it lands on your map, ready to price and plan.
              </p>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="max-w-[1120px] mx-auto px-5 sm:px-8 py-16 sm:py-24 text-center">
          <h2 className="text-[32px] sm:text-[40px] leading-[1.1] font-semibold tracking-[-0.018em]">Ready when you are.</h2>
          <p className="mt-4 text-[15px] text-mist-muted">Free to join. Keep your saves, prices and plans in one calm place.</p>
          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/signup"
              className="inline-flex items-center h-12 px-7 rounded-full bg-sky-400 text-night-950 text-base font-medium hover:bg-sky-300 active:scale-[0.985] transition"
            >
              Join free
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center h-12 px-6 rounded-full text-base font-medium text-mist hover:bg-night-800 transition-colors"
            >
              Sign in
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-night-700">
        <div className="max-w-[1120px] mx-auto px-5 sm:px-8 py-6 flex flex-col gap-3 text-xs text-mist-faint">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <p>© {new Date().getFullYear()} FIBI. Less scrolling. More living.</p>
            <div className="flex items-center gap-6">
              <Link href="/discover" className="text-sky-300 hover:text-sky-200">Discover</Link>
              <Link href="/travel-guides" className="text-sky-300 hover:text-sky-200">Guides</Link>
              <Link href="/privacy" className="text-sky-300 hover:text-sky-200">Privacy</Link>
              <Link href="/terms" className="text-sky-300 hover:text-sky-200">Terms</Link>
            </div>
          </div>
          <p>Prices are estimates shown as ranges, not live quotes. Check the official site before you book.</p>
        </div>
      </footer>
    </div>
  )
}
