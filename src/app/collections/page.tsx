import type { Metadata } from 'next'
import Link from 'next/link'
import CollectionBoardCard from '@/components/CollectionBoardCard'
import { listApprovedDirectoryBoards } from '@/lib/experiences/repository'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Collections | FIBI',
  description:
    'Ready-made trip boards planned for you. Open one and add it to your own plans.',
}

export default async function CollectionsPage() {
  const boards = await listApprovedDirectoryBoards()

  return (
    <div className="bg-aurora">
      <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-16">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-sky-300">Collections</p>
            <h1 className="mt-2 text-3xl sm:text-5xl font-semibold tracking-tight">
              Planned for you
            </h1>
            <p className="mt-3 text-base sm:text-lg text-mist-muted leading-relaxed">
              Ready-made boards of places worth keeping. Not a guide to read — a trip board you can
              open, browse, and add to your own plans.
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

        {boards.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-night-700 bg-night-800/80 p-8 text-center space-y-3">
            <p className="text-lg font-medium text-mist">No collections here yet.</p>
            <p className="text-sm text-mist-muted max-w-md mx-auto leading-relaxed">
              Start a trip in Plans, share it by link, and choose &ldquo;Submit to public
              collections&rdquo; if you&apos;d like it featured here. Or browse guides while we
              prepare the first boards.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link
                href="/discover"
                className="inline-flex items-center h-11 px-6 rounded-full bg-sky-400 text-night-950 text-sm font-medium hover:bg-sky-300 transition-colors"
              >
                Explore Discover
              </Link>
              <Link
                href="/travel-guides"
                className="inline-flex items-center h-11 px-6 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-700 transition-colors"
              >
                Read editorial guides
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((board) => (
              <CollectionBoardCard key={board.id} board={board} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
