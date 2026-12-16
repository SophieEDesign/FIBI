import type { Metadata } from 'next'
import Link from 'next/link'
import CollectionBoardCard from '@/components/CollectionBoardCard'
import { buildForYouFeed } from '@/lib/discover/for-you'
import { CATEGORY_LABELS } from '@/lib/discover/types'
import { coverForExperience } from '@/lib/discover/editorial-images'
import { listApprovedDirectoryBoards } from '@/lib/experiences/repository'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'For you',
    description:
      'Ready-made trip boards and personalised picks. Open one and add it to your own plans.',
    robots: { index: true, follow: true },
  }
}

export default async function CollectionsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [boards, feed] = await Promise.all([
    listApprovedDirectoryBoards(),
    buildForYouFeed(supabase, user?.id ?? null),
  ])

  return (
    <div className="bg-aurora">
      <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-16">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-sky-300">For you</p>
            <h1 className="mt-2 text-3xl sm:text-5xl font-semibold tracking-tight">
              Planned for you
            </h1>
            <p className="mt-3 text-base sm:text-lg text-mist-muted leading-relaxed">
              {user
                ? 'A shortlist from what you have saved, plus ready-made boards you can add to your plans.'
                : 'Ready-made boards of places worth keeping. Sign in to see picks shaped around you.'}
            </p>
            <p className="mt-3 text-sm text-mist-faint leading-relaxed">
              Looking for destination reading instead?{' '}
              <Link href="/travel-guides" className="text-sky-300 hover:text-sky-200">
                Explore guides
              </Link>
              .
            </p>
          </div>
          <Link
            href="/app/calendar"
            className="inline-flex items-center h-11 px-5 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-800 transition-colors shrink-0"
          >
            Share one of your boards
          </Link>
        </div>

        {feed.items.length > 0 ? (
          <section className="mt-12" aria-label="Chosen for you">
            <div className="mb-5">
              <h2 className="text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em]">
                {feed.personalised ? 'Chosen for you' : 'A calm shortlist'}
              </h2>
              <p className="mt-1.5 text-sm text-mist-muted">{feed.reason}</p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {feed.items.map((item) => {
                const cover = coverForExperience(item)
                return (
                  <Link
                    key={item.id}
                    href={`/discover/${item.slug || item.id}`}
                    className="group relative flex flex-col overflow-hidden rounded-[22px] border border-night-700 bg-night-800"
                  >
                    <div className="relative aspect-[4/5] overflow-hidden bg-night-900">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={cover.src}
                        alt={cover.alt}
                        className="absolute inset-0 h-full w-full object-cover"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-night-950 via-night-950/25 to-transparent" />
                      <span className="absolute left-3 top-3 inline-flex h-7 items-center rounded-full bg-night-950/55 px-2.5 text-xs font-medium backdrop-blur">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      <div className="absolute inset-x-0 bottom-0 p-4">
                        <h3 className="text-[17px] font-semibold leading-snug">{item.title}</h3>
                        <p className="mt-1 text-sm text-mist-muted">{item.where}</p>
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          </section>
        ) : null}

        <section className="mt-14" aria-label="Ready-made boards">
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
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {boards.map((board) => (
                <CollectionBoardCard key={board.id} board={board} />
              ))}
            </div>
          )}
        </section>
      </section>
    </div>
  )
}
