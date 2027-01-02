'use client'

import { useState } from 'react'
import ShareeAvatars, { type ShareePerson } from '@/components/ShareeAvatars'
import type { Itinerary, SavedItem } from '@/types/database'
import { getProxiedImageUrl } from '@/lib/image-proxy'
import { REGION_BY_SLUG } from '@/lib/discover/board-regions'
import {
  formatTripDates,
  hasInvertedDates,
  planTypeLabel,
  TRIP_COVER_GRADIENT,
  tripCoverUrl,
  tripLocationHint,
  tripPlaces,
  tripStatus,
  tripStatusMeta,
} from '@/lib/trip-board-meta'

interface TripBoardCardProps {
  itinerary: Itinerary
  items: SavedItem[]
  onOpen: () => void
  /** What the trip would cost, for example "£120 to £180". Left out when not given. */
  costLabel?: string | null
  /** People this plan is shared with (collaborate). */
  sharees?: ShareePerson[]
  unusableCovers?: ReadonlySet<string>
  /** Set for the owner only. Opens the date editor. */
  onCheckDates?: () => void
}

export default function TripBoardCard({
  itinerary,
  items,
  onOpen,
  costLabel = null,
  sharees = [],
  unusableCovers,
  onCheckDates,
}: TripBoardCardProps) {
  const places = tripPlaces(itinerary.id, items)
  const coverUrl = tripCoverUrl(itinerary, places, unusableCovers)
  const [failedCover, setFailedCover] = useState<string | null>(null)
  const location = tripLocationHint(
    places,
    itinerary.public_slug ? REGION_BY_SLUG[itinerary.public_slug] : null
  )
  const dates = formatTripDates(itinerary.start_date, itinerary.end_date)
  const status = tripStatusMeta(tripStatus(itinerary))
  const placeCount = places.length
  const proxiedCover = coverUrl && coverUrl !== failedCover ? getProxiedImageUrl(coverUrl) || coverUrl : null
  const checkDates = !!onCheckDates && hasInvertedDates(itinerary.start_date, itinerary.end_date)

  return (
    <article className="group flex flex-col overflow-hidden rounded-[22px] border border-[color:var(--border-subtle)] bg-white shadow-soft transition-[box-shadow,transform] duration-base ease-out md:hover:-translate-y-0.5 md:hover:shadow-soft-md">
      <button type="button" onClick={onOpen} className="flex w-full flex-1 flex-col text-left">
        <div className="relative aspect-[4/3] overflow-hidden bg-indigo-900">
          {proxiedCover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={proxiedCover}
              alt=""
              onError={() => setFailedCover(coverUrl)}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-slow ease-out md:group-hover:scale-[1.03]"
            />
          ) : (
            <div className={`absolute inset-0 ${TRIP_COVER_GRADIENT}`} aria-hidden />
          )}
          <div
            className="absolute inset-0 bg-gradient-to-t from-indigo-950/35 via-transparent to-transparent"
            aria-hidden
          />
          {!proxiedCover && location ? (
            <span className="absolute inset-x-3 bottom-2.5 flex items-center gap-1 text-xs font-medium text-white">
              <PinIcon />
              <span className="truncate">{location}</span>
            </span>
          ) : null}
          <span className="absolute right-2 top-2 rounded-full border border-[color:var(--border-subtle)] bg-white/90 px-2 py-0.5 text-[10px] font-medium text-charcoal shadow-soft backdrop-blur-sm">
            {planTypeLabel(itinerary)}
          </span>
          {itinerary.published_at ? (
            <span className="absolute left-2 top-2 rounded-full border border-[color:var(--border-subtle)] bg-white/90 px-2 py-0.5 text-[10px] font-medium text-charcoal shadow-soft backdrop-blur-sm">
              Public
            </span>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-3.5 sm:p-4">
          <h3 className="truncate text-[15px] font-semibold tracking-[-0.018em] text-charcoal sm:text-base">
            {itinerary.name}
          </h3>
          {proxiedCover && location && (
            <p className="flex items-center gap-1 truncate text-xs text-[color:var(--text-tertiary)]">
              <PinIcon />
              <span className="truncate">{location}</span>
            </p>
          )}
          {dates && (
            <p className="truncate text-[11px] text-[color:var(--text-secondary)] sm:text-xs">{dates}</p>
          )}
          <div className="mt-auto flex items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-[11px] text-[color:var(--text-secondary)]">
              <BookmarkIcon />
              {placeCount === 0 ? 'Empty' : placeCount}
            </span>
            <div className="flex items-center gap-2 min-w-0">
              {sharees.length > 0 ? <ShareeAvatars people={sharees} max={3} /> : null}
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${status.className}`}
              >
                {status.label}
              </span>
            </div>
          </div>
          {costLabel ? (
            <p className="truncate text-[11px] font-medium text-[color:var(--text-secondary)]">{costLabel}</p>
          ) : null}
        </div>
      </button>
      {checkDates ? (
        <div className="-mt-1 px-3.5 pb-3 sm:px-4">
          <button
            type="button"
            onClick={onCheckDates}
            className="rounded-full bg-[color:var(--status-warn-bg)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--status-warn-fg)] hover:underline sm:text-xs"
          >
            Check dates
          </button>
        </div>
      ) : null}
    </article>
  )
}

function PinIcon() {
  return (
    <svg
      className="h-3 w-3 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      viewBox="0 0 24 24"
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z"
      />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  )
}

function BookmarkIcon() {
  return (
    <svg
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      viewBox="0 0 24 24"
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6 4h12a1 1 0 011 1v15l-7-4-7 4V5a1 1 0 011-1z"
      />
    </svg>
  )
}
