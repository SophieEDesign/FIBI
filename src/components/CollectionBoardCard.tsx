import Link from 'next/link'
import type { ApprovedDirectoryBoard } from '@/types/database'

const FALLBACK_DESCRIPTION =
  'A ready-made board of places worth keeping. Open it, then add it to your own plans.'

export default function CollectionBoardCard({
  board,
}: {
  board: ApprovedDirectoryBoard
}) {
  const description = board.public_description?.trim() || FALLBACK_DESCRIPTION
  const placeLabel = `${board.place_count} ${board.place_count === 1 ? 'place' : 'places'}`

  return (
    <Link
      href={`/board/${board.public_slug}`}
      className="group rounded-2xl border border-night-700 bg-night-800/80 overflow-hidden hover:border-sky-400/50 transition-colors flex flex-col"
    >
      {board.cover_image_url ? (
        <div className="aspect-[16/9] w-full overflow-hidden bg-night-900">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={board.cover_image_url}
            alt=""
            className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
          />
        </div>
      ) : (
        <div className="aspect-[16/9] w-full bg-gradient-to-br from-night-700 via-night-800 to-night-900 flex items-end p-4">
          <span className="text-xs font-medium text-sky-300">
            {board.primary_city || 'Ready-made board'}
          </span>
        </div>
      )}

      <div className="p-5 flex-1 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-mist-faint">
          <span className="font-medium text-sky-300">Ready-made board</span>
          {board.directory_featured ? (
            <>
              <span aria-hidden>·</span>
              <span className="text-sky-300 font-medium">Featured</span>
            </>
          ) : null}
        </div>

        <div className="space-y-2 flex-1">
          <h2 className="text-lg font-semibold text-mist group-hover:text-sky-200 transition-colors leading-snug">
            {board.name}
          </h2>
          <p className="text-sm text-mist-muted leading-relaxed line-clamp-3">{description}</p>
        </div>

        <div className="space-y-2 pt-1 border-t border-night-700">
          <p className="text-xs text-mist-faint">
            {placeLabel}
            {board.primary_city ? ` · ${board.primary_city}` : ''}
            {' · '}
            By {board.author_name}
          </p>
          <p className="text-sm font-medium text-sky-300 group-hover:text-sky-200 transition-colors">
            Open and add to your plans →
          </p>
        </div>
      </div>
    </Link>
  )
}
