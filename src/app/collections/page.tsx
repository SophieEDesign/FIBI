import type { Metadata } from 'next'
import Link from 'next/link'
import CollectionBoardCard from '@/components/CollectionBoardCard'
import ForYouTrack from '@/components/ForYouTrack'
import GuideCardLink from '@/components/guides/GuideCardLink'
import SaveExperienceButton from '@/components/SaveExperienceButton'
import TasteChips from '@/components/TasteChips'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { publicAuthHref } from '@/lib/auth-redirect'
import { boardRegions, featuredBadgeIds, REGION_BY_SLUG, regionSlug } from '@/lib/discover/board-regions'
import { buildForYouFeed } from '@/lib/discover/for-you'
import { CATEGORY_LABELS } from '@/lib/discover/types'
import { coverForExperience } from '@/lib/discover/editorial-images'
import { listApprovedDirectoryBoards } from '@/lib/experiences/repository'
import { createClient } from '@/lib/supabase/server'
import { getSiteUrl } from '@/lib/travel-guides-shared'

export const dynamic = 'force-dynamic'

/** Boards shown before the shortlist. Six fills whole rows at two and three columns. */
const LEAD_BOARD_COUNT = 6

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = getSiteUrl()
  const title = 'For you'
  const description =
    'Ready-made trip boards and personalised picks. Open one and add it to your own plans.'

  return {
    title,
    description,
    alternates: { canonical: `${siteUrl}/collections` },
    robots: { index: true, follow: true },
    openGraph: {
      title,
      description,
      url: `${siteUrl}/collections`,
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

export default async function CollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ region?: string | string[] }>
}) {
  const params = await searchParams
  const requestedRegion = Array.isArray(params.region) ? params.region[0] : params.region
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const member = user && !isAnonymousUser(user) ? user : null

  const boards = await listApprovedDirectoryBoards()
  const feed = member ? await buildForYouFeed(supabase, member.id, boards) : null

  const personal = feed?.personalised ? feed : null
  const shortlist = personal && personal.picks.length > 0 ? personal : null
  const guides = personal?.guides ?? []
  const split = Boolean(shortlist || guides.length > 0)
  const orderedBoards = personal
    ? personal.boards
    : boards.map((board) => ({ item: board, score: 0, reason: null, reasonKind: null }))
  const boardItems = orderedBoards.map(({ item }) => item)
  const featuredBadges = featuredBadgeIds(boardItems)
  const regions = boardRegions(boardItems)
  const region = regions.find((r) => r.slug === requestedRegion) ?? null
  const filteredBoards = region
    ? orderedBoards.filter(({ item }) => {
        const label = REGION_BY_SLUG[item.public_slug]
        return Boolean(label) && regionSlug(label) === region.slug
      })
    : null

  const leadBoards = filteredBoards ?? (split ? orderedBoards.slice(0, LEAD_BOARD_COUNT) : orderedBoards)
  const moreBoards = split && !filteredBoards ? orderedBoards.slice(LEAD_BOARD_COUNT) : []

  const renderBoard = ({ item: board, reason, reasonKind }: (typeof orderedBoards)[number]) =>
    personal ? (
      <ForYouTrack key={board.id} kind="board" reason={reasonKind}>
        <CollectionBoardCard board={board} reason={reason} featured={featuredBadges.has(board.id)} />
      </ForYouTrack>
    ) : (
      <CollectionBoardCard key={board.id} board={board} featured={featuredBadges.has(board.id)} />
    )

  const intro = personal
    ? 'Ready-made boards you can add to your plans, with a few places chosen around what you love.'
    : member
      ? 'Ready-made boards you can add to your plans. Save a few places and you will see picks shaped around you here.'
      : 'Ready-made boards of places worth keeping. Sign in to see picks shaped around you.'

  return (
    <div className="bg-aurora">
      <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-16">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-sky-300">For you</p>
            <h1 className="mt-2 text-3xl sm:text-5xl font-semibold tracking-tight">
              Planned for you
            </h1>
            <p className="mt-3 text-base sm:text-lg text-mist-muted leading-relaxed">{intro}</p>
            <p className="mt-3 text-sm text-mist-faint leading-relaxed">
              Looking for destination reading instead?{' '}
              <Link href="/travel-guides" className="text-sky-300 hover:text-sky-200">
                Explore guides
              </Link>
              .
            </p>
          </div>
          {member ? (
            <Link
              href="/app/calendar"
              className="inline-flex items-center h-11 px-5 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-800 transition-colors shrink-0"
            >
              Share one of your boards
            </Link>
          ) : (
            <div className="space-y-1.5 sm:text-right">
              <Link
                href={publicAuthHref('/login', '/collections', '/app/calendar')}
                className="inline-flex items-center min-h-11 px-5 py-2 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-800 transition-colors"
              >
                Sign in or join free to share one of your boards
              </Link>
              <p className="px-5 text-sm text-mist-muted">
                New here?{' '}
                <Link
                  href={publicAuthHref('/signup', '/collections', '/app/calendar')}
                  className="inline-block py-1 text-sky-300 hover:text-sky-200"
                >
                  Join free
                </Link>
              </p>
            </div>
          )}
        </div>

        {feed?.tasteAvailable ? (
          <TasteChips initialChips={feed.chips} coldStart={!feed.personalised} hasHome={feed.hasHome} />
        ) : null}

        <section className="mt-12" aria-label="Ready-made boards">
          <h2 className="text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em]">
            Ready-made boards
          </h2>
          <p className="mt-1.5 text-sm text-mist-muted">
            Curated trip boards — open one and add it to your own plans.
          </p>

          {boards.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-night-700 bg-night-800/80 p-8 text-center space-y-3">
              <p className="text-lg font-medium text-mist">No collections here yet.</p>
              <p className="text-sm text-mist-muted max-w-md mx-auto leading-relaxed">
                Start a trip in Plans, share it by link, and choose &ldquo;Submit to public
                collections&rdquo; if you&apos;d like it featured here.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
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
              {regions.length > 1 ? (
                <nav aria-label="Filter boards by region" className="mt-5 -mx-5 sm:mx-0 flex gap-2 overflow-x-auto px-5 py-1 sm:flex-wrap sm:px-0 [scrollbar-width:none]">
                  {[{ slug: '', label: 'All' }, ...regions].map(({ slug, label }) => {
                    const active = (region?.slug ?? '') === slug
                    return (
                      <Link
                        key={slug || 'all'}
                        href={slug ? `/collections?region=${slug}` : '/collections'}
                        scroll={false}
                        aria-current={active ? 'page' : undefined}
                        className={`inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors ${
                          active
                            ? 'border-sky-400 bg-sky-400 text-night-950'
                            : 'border-night-600 text-mist hover:bg-night-800'
                        }`}
                      >
                        {label}
                      </Link>
                    )
                  })}
                </nav>
              ) : null}
              <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {leadBoards.map(renderBoard)}
              </div>
            </>
          )}
        </section>

        {shortlist ? (
          <section className="mt-14" aria-label="Chosen for you">
            <div className="mb-5">
              <h2 className="text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em]">
                Chosen for you
              </h2>
              <p className="mt-1.5 text-sm text-mist-muted">{shortlist.reason}</p>
            </div>
            <div className="-mx-5 sm:-mx-8 flex gap-4 overflow-x-auto snap-x scroll-px-5 sm:scroll-px-8 px-5 sm:px-8 pb-3 [scrollbar-width:thin]">
              {shortlist.picks.map(({ item, reason, reasonKind }) => {
                const cover = coverForExperience(item)
                return (
                  <ForYouTrack
                    key={item.id}
                    kind="experience"
                    reason={reasonKind}
                    className="flex shrink-0 snap-start flex-col gap-2 w-[168px] sm:w-[190px]"
                  >
                    <Link
                      href={`/discover/${item.slug || item.id}`}
                      className="group relative block overflow-hidden rounded-[20px] border border-night-700 bg-night-900 h-[220px] w-full sm:h-[240px] hover:border-sky-400/50 transition-colors"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={cover.src}
                        alt={cover.alt}
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-night-950 via-night-950/25 to-transparent" />
                      <span className="absolute left-2.5 top-2.5 inline-flex h-6 items-center rounded-full bg-night-950/55 px-2 text-[11px] font-medium backdrop-blur">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      <div className="absolute inset-x-0 bottom-0 p-3">
                        <h3 className="text-[15px] font-semibold leading-snug line-clamp-2">
                          {item.title}
                        </h3>
                        <p className="mt-1 text-xs text-mist-muted truncate">{item.where}</p>
                      </div>
                    </Link>
                    {reason ? <p className="text-xs leading-snug text-sky-300 line-clamp-2">{reason}</p> : null}
                    <SaveExperienceButton item={item} label="Save" size="sm" className="mt-auto" />
                  </ForYouTrack>
                )
              })}
            </div>
          </section>
        ) : null}

        {guides.length > 0 ? (
          <section className="mt-14" aria-label="Guides for you">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em]">Guides for you</h2>
              <Link href="/travel-guides" className="text-sm text-sky-300 hover:text-sky-200">
                Explore guides →
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {guides.map(({ item: guide, reason, reasonKind }) => (
                <ForYouTrack key={guide.id} kind="guide" reason={reasonKind} className="flex flex-col gap-2">
                  <GuideCardLink guide={guide} />
                  {reason ? <p className="text-xs text-sky-300">{reason}</p> : null}
                </ForYouTrack>
              ))}
            </div>
          </section>
        ) : null}

        {moreBoards.length > 0 ? (
          <section className="mt-14" aria-label="More boards">
            <h2 className="text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em]">
              More boards
            </h2>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {moreBoards.map(renderBoard)}
            </div>
          </section>
        ) : null}
      </section>
    </div>
  )
}
