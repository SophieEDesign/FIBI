import Link from 'next/link'
import { REGION_BY_SLUG } from '@/lib/discover/board-regions'
import type { ApprovedDirectoryBoard } from '@/types/database'

const FALLBACK_DESCRIPTION =
  'A ready-made board of places worth keeping. Open it, then add it to your own plans.'

const COVER_BY_SLUG: Record<string, string> = {
  'hampshire-adventures': '/editorial/forest.jpg',
  'discover-the-dorset-coast': '/editorial/places/durdle-door.jpg',
  'cornwall-escapes': '/editorial/places/cornwall-coast.jpg',
  'rainy-day-adventures': '/editorial/places/bath.jpg',
  'your-2027-festival-bucket-list': '/editorial/festival.jpg',
  'europe-beyond-the-obvious': '/editorial/village.jpg',
  'a-little-time-for-yourself': '/editorial/weekend.jpg',
  'somewhere-completely-different': '/editorial/adventure.jpg',
  'north-wales-escapes': '/editorial/adventure.jpg',
  'scotland-escapes': '/editorial/lakes.jpg',
  'uk-gardens-and-slow-weekends': '/editorial/places/cotswolds-bibury.jpg',
}

const COVER_FALLBACKS = [
  '/editorial/coast.jpg',
  '/editorial/forest.jpg',
  '/editorial/adventure.jpg',
  '/editorial/places/cotswolds-bibury.jpg',
  '/editorial/places/cornwall-coast.jpg',
  '/editorial/weekend.jpg',
  '/editorial/festival.jpg',
  '/editorial/relax.jpg',
]

export function coverForBoard(board: ApprovedDirectoryBoard): string {
  if (board.cover_image_url) return board.cover_image_url
  if (COVER_BY_SLUG[board.public_slug]) return COVER_BY_SLUG[board.public_slug]
  let hash = 0
  for (let i = 0; i < board.public_slug.length; i++) {
    hash = (hash + board.public_slug.charCodeAt(i) * (i + 1)) % COVER_FALLBACKS.length
  }
  return COVER_FALLBACKS[hash] || COVER_FALLBACKS[0]
}

function regionLabel(board: ApprovedDirectoryBoard): string | null {
  return REGION_BY_SLUG[board.public_slug] || null
}

export default function CollectionBoardCard({
  board,
  reason,
}: {
  board: ApprovedDirectoryBoard
  /** Why this board was picked for the person looking. */
  reason?: string | null
}) {
  const description = board.public_description?.trim() || FALLBACK_DESCRIPTION
  const placeLabel = `${board.place_count} ${board.place_count === 1 ? 'place' : 'places'}`
  const coverSrc = coverForBoard(board)
  const region = regionLabel(board)

  return (
    <Link
      href={`/board/${board.public_slug}`}
      className="group rounded-2xl border border-night-700 bg-night-800/80 overflow-hidden hover:border-sky-400/50 transition-colors flex flex-col"
    >
      <div className="aspect-[16/9] w-full overflow-hidden bg-night-900 relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverSrc}
          alt=""
          className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-night-950/70 via-transparent to-transparent"
          aria-hidden
        />
        {region ? (
          <span className="absolute left-4 bottom-3 text-xs font-medium text-white/90">{region}</span>
        ) : null}
      </div>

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
          {reason ? <p className="text-xs font-medium text-sky-300">{reason}</p> : null}
        </div>

        <div className="space-y-2 pt-1 border-t border-night-700">
          <p className="text-xs text-mist-faint">
            {placeLabel}
            {region ? ` · ${region}` : ''}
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
