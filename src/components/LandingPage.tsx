'use client'

import Link from 'next/link'
import CookieSettingsButton from '@/components/CookieSettingsButton'
import { useState } from 'react'
import CostBreakdownDemo from '@/components/CostBreakdownDemo'
import HeroDiscoverSearch from '@/components/HeroDiscoverSearch'
import HeroExperienceCarousel from '@/components/HeroExperienceCarousel'
import { AdventurePanel, InspirationRail, MoodTile } from '@/components/InspirationRail'
import UpdatesSignupPopup from '@/components/UpdatesSignupPopup'
import { coverForExperience, ADVENTURE_PANELS, MOOD_TILES, SEASON_TILES } from '@/lib/discover/editorial-images'
import { CATEGORY_LABELS, type CatalogueItem } from '@/lib/discover/types'
import type { GuideCard } from '@/lib/travel-guides-shared'

const JOURNEY = [
  { n: '01', title: 'Discover', body: 'Find days out, events, hidden gems and weekends worth doing.' },
  { n: '02', title: 'Save', body: 'Keep what inspires you, or bring it in from Instagram and TikTok.' },
  { n: '03', title: 'Plan', body: 'Work out when, how to get there, where to stay and what it may cost.' },
  { n: '04', title: 'Go', body: 'Get out there and actually do it.' },
]

const NAV_LINKS = [
  { href: '/discover', label: 'Explore' },
  { href: '/travel-guides', label: 'Guides' },
  { href: '/collections', label: 'Collections' },
  { href: '/#how', label: 'How it works' },
]

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="FIBI home">
      <img src="/fibi-mark.png" alt="FIBI" className="h-7 w-auto" />
      <span className="text-[16px] font-semibold tracking-[0.11em] text-mist">FIBI</span>
    </Link>
  )
}

export default function LandingPage({
  guides = [],
  teasers = [],
  signedIn = false,
}: {
  guides?: GuideCard[]
  teasers?: CatalogueItem[]
  signedIn?: boolean
}) {
  const [mapImageFailed, setMapImageFailed] = useState(false)
  const [updatesOpenSignal, setUpdatesOpenSignal] = useState(0)

  return (
    <div className="min-h-screen bg-night-950 text-mist">
      <header className="sticky top-0 z-20 bg-night-950/70 backdrop-blur-xl backdrop-saturate-150">
        <div className="max-w-[1180px] mx-auto px-5 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          <Logo />
          <nav className="flex items-center gap-0.5 sm:gap-2 shrink-0" aria-label="Main">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="hidden sm:inline-flex px-3 lg:px-4 h-10 items-center rounded-full text-sm font-medium text-mist-muted hover:bg-night-800 hover:text-mist transition-colors"
              >
                {link.label}
              </Link>
            ))}
            {signedIn ? (
              <Link
                href="/app"
                className="px-3.5 sm:px-4 h-10 inline-flex items-center rounded-full text-sm font-medium bg-sky-400 text-night-950 hover:bg-sky-300 transition-colors"
              >
                Your experiences
              </Link>
            ) : (
              <>
                <Link href="/login" className="px-2.5 sm:px-4 h-10 inline-flex items-center rounded-full text-sm font-medium text-mist hover:bg-night-800 transition-colors">
                  Sign in
                </Link>
                <Link href="/signup" className="px-3.5 sm:px-4 h-10 inline-flex items-center rounded-full text-sm font-medium bg-sky-400 text-night-950 hover:bg-sky-300 transition-colors">
                  Join free
                </Link>
              </>
            )}
          </nav>
        </div>
        <nav className="sm:hidden border-t border-night-800" aria-label="Sections">
          <div className="max-w-[1180px] mx-auto px-5 h-10 flex items-center gap-0.5 overflow-x-auto">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="px-3 h-8 inline-flex items-center shrink-0 rounded-full text-[13px] text-mist-muted hover:bg-night-800 hover:text-mist transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </nav>
      </header>

      <main>
        <section className="bg-aurora overflow-hidden">
          <div className="max-w-[1180px] mx-auto px-5 sm:px-8 pt-10 sm:pt-16">
            <div className="flex flex-col gap-5 sm:gap-6 max-w-[640px]">
              <p className="inline-flex self-start items-center gap-2 rounded-full border border-night-600 bg-night-800/70 px-3 py-1.5 text-[12px] sm:text-[13px] text-mist">
                <svg className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="#F0C23A" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                </svg>
                For everything you&apos;ve saved and never done
              </p>
              <h1 className="text-[40px] sm:text-[64px] lg:text-[76px] leading-[1.01] font-semibold tracking-[-0.035em]">
                Less scrolling.
                <br />
                More living.
              </h1>
              <p className="max-w-[520px] text-[16px] sm:text-xl leading-[1.5] text-mist-muted">
                Discover new experiences, save what inspires you and turn your ideas into real-life plans.
              </p>
            </div>
          </div>
          <div className="mt-8 sm:mt-10">
            <HeroExperienceCarousel />
          </div>
          <div className="max-w-[1180px] mx-auto px-5 sm:px-8 mt-8 sm:mt-10 pb-14 sm:pb-24">
            <div
              id="search"
              className="max-w-[560px] scroll-mt-24 rounded-[22px] border border-night-700/80 bg-night-800/50 backdrop-blur p-3.5 sm:p-4"
            >
              <HeroDiscoverSearch />
              <p className="mt-3 text-[13px] text-mist-muted">
                Free. No account needed to explore.{' '}
                <Link href="/sample-trip" className="text-sky-300 hover:text-sky-200">
                  Or look around a sample trip.
                </Link>
              </p>
            </div>
          </div>
        </section>

        <section className="pt-16 sm:pt-20 space-y-4 px-5 sm:px-8 max-w-[1180px] mx-auto" aria-labelledby="adventure">
          <div className="mb-2">
            <h2 id="adventure" className="text-[28px] sm:text-[36px] leading-[1.1] font-semibold tracking-[-0.02em]">
              Find your next adventure
            </h2>
            <p className="mt-2 text-mist-muted">Browse by feeling. No forms required.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {ADVENTURE_PANELS.map((panel) => (
              <AdventurePanel key={panel.id} {...panel} />
            ))}
          </div>
        </section>

        <div className="pt-16 sm:pt-20">
          <InspirationRail title="What's your mood?" subtitle="A quick way into the kind of day you want.">
            {MOOD_TILES.map((mood) => (
              <MoodTile key={mood.id} href={mood.href} title={mood.title} image={mood.image} />
            ))}
          </InspirationRail>
        </div>

        <div className="pt-16 sm:pt-20">
          <InspirationRail title="Something to look forward to" subtitle="Seasonal inspiration, ready when you are." href="/discover">
            {SEASON_TILES.map((tile) => (
              <MoodTile key={tile.id} href={tile.href} title={tile.title} image={tile.image} large />
            ))}
          </InspirationRail>
        </div>

        <section id="days-out" className="max-w-[1180px] mx-auto px-5 sm:px-8 pt-16 sm:pt-24 scroll-mt-24" aria-labelledby="try">
          <div className="flex items-end justify-between gap-4 flex-wrap mb-5">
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {teasers.map((item) => {
              const cover = coverForExperience(item)
              return (
                <Link
                  key={item.id}
                  href={`/discover/${item.id}`}
                  className="group relative block overflow-hidden rounded-[22px] border border-night-700 min-h-[360px]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cover.src}
                    alt={cover.alt}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-slow ease-out group-hover:scale-[1.03]"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-night-950 via-night-950/35 to-transparent" />
                  <div className="absolute left-4 top-4">
                    <span className="inline-flex items-center h-7 px-2.5 rounded-full bg-night-950/55 backdrop-blur text-xs font-medium">
                      {CATEGORY_LABELS[item.category]}
                    </span>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-5">
                    <h3 className="text-[20px] font-semibold leading-snug">{item.title}</h3>
                    <p className="mt-1 text-sm text-mist/85">{item.where}</p>
                    <p className="mt-2 text-sm text-mist-muted line-clamp-2">{item.summary}</p>
                  </div>
                </Link>
              )
            })}
          </div>
        </section>

        <section id="how" className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-16 sm:pt-20 scroll-mt-24" aria-labelledby="journey">
          <h2 id="journey" className="sr-only">
            How FIBI works
          </h2>
          <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {JOURNEY.map((s) => (
              <li key={s.n} className="pt-4 border-t border-night-700">
                <span className="font-mono text-sm text-sky-300">{s.n}</span>
                <h3 className="mt-1.5 text-xl font-medium">{s.title}</h3>
                <p className="mt-1.5 text-[15px] text-mist-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="max-w-[1180px] mx-auto px-5 sm:px-8 pt-16 sm:pt-24">
          <div className="relative min-h-[360px] sm:min-h-[420px] rounded-[22px] overflow-hidden border border-night-700">
            {!mapImageFailed ? (
              <img
                src="/landing/map.jpg"
                alt="Saved experiences shown as pins on a map"
                className="absolute inset-0 w-full h-full object-cover"
                onError={() => setMapImageFailed(true)}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/editorial/pier.jpg" alt="Westminster and the River Thames" className="absolute inset-0 w-full h-full object-cover" />
            )}
            <div className="absolute inset-0 bg-night-950/45" />
            <div className="absolute left-4 bottom-4 sm:left-8 sm:bottom-8 right-4 sm:right-auto max-w-md px-5 py-4 rounded-2xl bg-night-950/70 backdrop-blur-xl border border-white/10">
              <p className="text-xl font-semibold">See it. Save it. Make it happen.</p>
              <p className="mt-1.5 text-sm text-mist-muted">
                Bring your favourite finds from Instagram, TikTok and anywhere else into one calm place.
              </p>
              <Link
                href="/add"
                className="mt-4 inline-flex items-center h-10 px-5 rounded-full bg-sky-400 text-night-950 text-sm font-medium hover:bg-sky-300 transition"
              >
                Save an experience
              </Link>
            </div>
          </div>
        </section>

        <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-16 sm:pt-24" aria-labelledby="costing">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-sm font-medium text-sky-300">Intelligent planning</p>
              <h2 id="costing" className="mt-2 text-[30px] sm:text-[40px] leading-[1.1] font-semibold tracking-[-0.02em]">
                From inspiration to a real plan.
              </h2>
              <p className="mt-4 text-lg text-mist-muted">
                Once something catches your eye, FIBI helps with the practical side — how to get there, when to go, where
                to stay and what it may cost.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/discover"
                  className="inline-flex items-center h-12 px-7 rounded-full bg-sky-400 text-night-950 text-base font-medium hover:bg-sky-300 active:scale-[0.985] transition"
                >
                  Discover experiences
                </Link>
                <Link
                  href="/sample-trip"
                  className="inline-flex items-center h-12 px-6 rounded-full text-base font-medium text-mist hover:bg-night-800 transition-colors"
                >
                  See a sample plan
                </Link>
              </div>
            </div>
            <CostBreakdownDemo />
          </div>
        </section>

        <section id="guides-section" className="max-w-[1180px] mx-auto px-5 sm:px-8 pt-16 sm:pt-24 scroll-mt-24" aria-labelledby="guides">
          <div className="flex items-end justify-between gap-4 flex-wrap mb-5">
            <div>
              <h2 id="guides" className="text-[28px] sm:text-[36px] leading-[1.1] font-semibold tracking-[-0.018em]">
                Guides to explore
              </h2>
              <p className="mt-2 text-mist-muted">Hidden gems and places worth knowing about, written by FIBI.</p>
            </div>
            <Link href="/travel-guides" className="text-sm font-medium text-sky-300 hover:text-sky-200">
              All guides →
            </Link>
          </div>
          {guides.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {guides.map((g) => (
                <Link
                  key={g.id}
                  href={`/travel-guides/${g.slug}`}
                  className="group relative block overflow-hidden rounded-[22px] border border-night-700 min-h-[280px]"
                >
                  {g.cover_image_url ? (
                    <img
                      src={g.cover_image_url}
                      alt={g.title}
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-slow group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src="/editorial/places/cotswolds-bibury.jpg" alt={g.title} className="absolute inset-0 h-full w-full object-cover" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-night-950 via-night-950/40 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-5">
                    <p className="text-xs text-mist/80">{g.destination_name || g.city || g.country}</p>
                    <h3 className="mt-1 text-[18px] font-semibold leading-snug">{g.title}</h3>
                    {g.excerpt ? <p className="mt-2 text-sm text-mist-muted line-clamp-2">{g.excerpt}</p> : null}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <Link
              href="/travel-guides"
              className="block overflow-hidden rounded-[22px] border border-night-700 min-h-[220px] relative"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/editorial/places/cotswolds-bibury.jpg" alt="A quiet Cotswolds village for travel inspiration" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-night-950/55" />
              <div className="absolute inset-x-0 bottom-0 p-6">
                <h3 className="text-lg font-semibold">Browse the FIBI guides</h3>
                <p className="mt-1 text-mist-muted">Save the experiences you love straight into your own plans.</p>
              </div>
            </Link>
          )}
        </section>

        <section className="max-w-[1120px] mx-auto px-5 sm:px-8 py-16 sm:py-24 text-center">
          <h2 className="text-[32px] sm:text-[40px] leading-[1.1] font-semibold tracking-[-0.018em]">
            {signedIn ? 'Back to your experiences.' : 'Ready when you are.'}
          </h2>
          <p className="mt-4 text-[15px] text-mist-muted">
            {signedIn
              ? 'Your saves and plans are waiting whenever you are.'
              : 'Free to join. Keep your inspiration, saves and plans in one calm place.'}
          </p>
          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
            {signedIn ? (
              <Link
                href="/app"
                className="inline-flex items-center h-12 px-7 rounded-full bg-sky-400 text-night-950 text-base font-medium hover:bg-sky-300 active:scale-[0.985] transition"
              >
                Open your experiences
              </Link>
            ) : (
              <>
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
              </>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-night-700">
        <div className="max-w-[1120px] mx-auto px-5 sm:px-8 py-6 flex flex-col gap-3 text-xs text-mist-faint">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <p>© {new Date().getFullYear()} FIBI. Less scrolling. More living.</p>
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
              <Link href="/discover" className="text-sky-300 hover:text-sky-200">
                Explore
              </Link>
              <Link href="/travel-guides" className="text-sky-300 hover:text-sky-200">
                Guides
              </Link>
              <Link href="/collections" className="text-sky-300 hover:text-sky-200">
                Collections
              </Link>
              <button type="button" onClick={() => setUpdatesOpenSignal((n) => n + 1)} className="text-sky-300 hover:text-sky-200">
                Get updates
              </button>
              <Link href="/privacy" className="text-sky-300 hover:text-sky-200">
                Privacy
              </Link>
              <Link href="/terms" className="text-sky-300 hover:text-sky-200">
                Terms
              </Link>
              <CookieSettingsButton className="text-sky-300 hover:text-sky-200" />
            </div>
          </div>
          <p>Featured place photos are from Wikimedia Commons (credited per image). Prices are estimates, not live quotes.</p>
        </div>
      </footer>

      <UpdatesSignupPopup openSignal={updatesOpenSignal} />
    </div>
  )
}
