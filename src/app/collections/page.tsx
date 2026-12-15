import type { Metadata } from 'next'
import Link from 'next/link'
import { listApprovedDirectoryBoards } from '@/lib/experiences/repository'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Creator Collections | FIBI',
  description:
    'Thoughtful trip boards shared by the FIBI community and reviewed by our editors.',
}

export default async function CollectionsPage() {
  const boards = await listApprovedDirectoryBoards()

  return (
    <div className="bg-aurora">
      <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-16">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-sky-300">Community</p>
            <h1 className="mt-2 text-3xl sm:text-5xl font-semibold tracking-tight">
              Collections worth keeping
            </h1>
            <p className="mt-3 max-w-2xl text-base sm:text-lg text-mist-muted">
              Curated boards from fellow travellers, checked by our editors. Open any collection to see the places on a map or save them to your own plans.
            </p>
          </div>
          <Link
            href="/app/calendar"
            className="inline-flex items-center h-11 px-5 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-800 transition-colors"
          >
            Share one of your boards
          </Link>
        </div>

        {boards.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-night-700 bg-night-800/80 p-8 text-center space-y-3">
            <p className="text-lg font-medium text-mist">No public collections yet.</p>
            <p className="text-sm text-mist-muted max-w-md mx-auto">
              Start a trip in Plans, share it by link, and choose &ldquo;Submit to public collections&rdquo; if you&apos;d like it featured here.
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
              <Link
                key={board.id}
                href={`/board/${board.public_slug}`}
                className="group rounded-2xl border border-night-700 bg-night-800/80 overflow-hidden hover:border-sky-400/50 transition-colors flex flex-col"
              >
                {board.cover_image_url ? (
                  <div className="aspect-[16/9] w-full overflow-hidden bg-night-900">
                    <img
                      src={board.cover_image_url}
                      alt={board.name}
                      className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  </div>
                ) : (
                  <div className="aspect-[16/9] w-full bg-gradient-to-br from-night-700 via-night-800 to-night-900 flex items-end p-4">
                    <span className="text-xs font-medium text-sky-300">
                      {board.primary_city || 'Collection'}
                    </span>
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-mist-faint">
                      <span>
                        {board.place_count} {board.place_count === 1 ? 'place' : 'places'}
                      </span>
                      {board.primary_city ? <span>· {board.primary_city}</span> : null}
                      {board.directory_featured ? (
                        <span className="text-sky-300 font-medium">· Featured</span>
                      ) : null}
                    </div>
                    <h2 className="mt-1.5 text-lg font-semibold text-mist group-hover:text-sky-200 transition-colors">
                      {board.name}
                    </h2>
                    {board.public_description ? (
                      <p className="mt-1.5 text-sm text-mist-muted line-clamp-2">
                        {board.public_description}
                      </p>
                    ) : null}
                  </div>
                  <p className="text-xs text-mist-faint">By {board.author_name}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
