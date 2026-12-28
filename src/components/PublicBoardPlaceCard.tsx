'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import BoardMapThumb from '@/components/BoardMapThumb'
import { PlansIcon } from '@/components/CalendarView/icons'
import { focusRing } from '@/components/CalendarView/styles'
import type { MapThumb } from '@/lib/board-place-image'

const actionClass = `inline-flex min-h-9 items-center rounded-lg text-[13px] font-medium text-[color:var(--text-link)] transition-colors duration-fast hover:text-[color:var(--text-link-hover)] sm:text-sm ${focusRing}`

type Props = {
  id: string
  title: string
  location: string
  dates?: string
  blurb?: string
  category?: string
  imageSrc: string
  mapThumb?: MapThumb | null
  url: string
  experienceSlug?: string | null
  directionsUrl: string | null
  number?: number
  onShowOnMap?: () => void
}

export default function PublicBoardPlaceCard({
  id,
  title,
  location,
  dates,
  blurb,
  category,
  imageSrc,
  mapThumb,
  url,
  experienceSlug,
  directionsUrl,
  number,
  onShowOnMap,
}: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const detailsHref = experienceSlug ? `/discover/${experienceSlug}` : null

  const primaryLink = (className: string, children: ReactNode, decorative = false) => {
    const shared = {
      className,
      ...(decorative ? { tabIndex: -1, 'aria-hidden': true } : {}),
    }
    return detailsHref ? (
      <Link href={detailsHref} {...shared}>
        {children}
      </Link>
    ) : (
      <a href={url} target="_blank" rel="noopener noreferrer" {...shared}>
        {children}
      </a>
    )
  }

  return (
    <li
      id={`board-item-${id}`}
      className="flex min-w-0 scroll-mt-32 flex-col overflow-hidden rounded-2xl border border-[color:var(--border-subtle)] bg-[color:var(--surface-card)] text-[color:var(--text-primary)] transition-[border-color,box-shadow] duration-fast target:border-accent hover:border-accent hover:shadow-soft"
    >
      <div className="relative aspect-square w-full shrink-0 overflow-hidden bg-[color:var(--bg-inset)]">
        {primaryLink(
          'absolute inset-0 block',
          mapThumb ? (
            <BoardMapThumb map={mapThumb} />
          ) : failedSrc === imageSrc ? (
            <span className="absolute inset-0 grid place-items-center bg-[linear-gradient(135deg,rgba(88,184,248,0.38)_0%,rgba(200,136,216,0.34)_55%,rgba(232,184,8,0.28)_100%)]">
              <PlansIcon name="pin" className="h-7 w-7" strokeWidth={1.6} />
            </span>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageSrc}
              alt=""
              loading="lazy"
              onError={() => setFailedSrc(imageSrc)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ),
          true
        )}
        {number ? (
          <button
            type="button"
            onClick={onShowOnMap}
            aria-label={`Show stop ${number} on the map`}
            className={`absolute left-2.5 top-2.5 z-[1] grid h-[30px] min-w-[30px] place-items-center rounded-full border-2 border-white bg-sky-600 px-1 text-sm font-semibold leading-none text-white shadow-pin ${focusRing}`}
          >
            {number}
          </button>
        ) : null}
        <div className="pointer-events-none absolute right-2.5 top-2.5 flex max-w-[calc(100%-3.75rem)] items-center gap-1">
          {category ? (
            <span className="min-w-0 truncate rounded-full bg-indigo-950/70 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
              {category}
            </span>
          ) : null}
          {!detailsHref ? (
            <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-950/70 text-white">
              <PlansIcon name="external" className="h-3 w-3" />
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1 px-3 pb-2 pt-3 sm:px-3.5 sm:pb-2.5 sm:pt-3.5">
        <div className="flex-1">
          <h3 className="break-words text-[15px] font-medium leading-[1.3] sm:text-base">
            {primaryLink(
              `line-clamp-3 rounded underline-offset-4 hover:underline ${focusRing}`,
              <>
                {title}
                {detailsHref ? null : <span className="sr-only"> (opens in a new tab)</span>}
              </>
            )}
          </h3>
          {location ? <p className="mt-0.5 line-clamp-2 text-sm text-secondary">{location}</p> : null}
          {dates ? <p className="mt-0.5 text-sm text-secondary">{dates}</p> : null}
          {blurb ? <p className="mt-2 line-clamp-2 text-sm leading-snug text-secondary">{blurb}</p> : null}
        </div>
        <div className="flex flex-col items-start pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
          {detailsHref ? (
            <Link href={detailsHref} className={`${actionClass} w-full`}>
              Cost &amp; details
            </Link>
          ) : !directionsUrl ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className={actionClass}>
              Open
            </a>
          ) : null}
          {directionsUrl ? (
            <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className={actionClass}>
              Directions
            </a>
          ) : null}
          {onShowOnMap ? (
            <button type="button" onClick={onShowOnMap} className={actionClass}>
              Show on map
            </button>
          ) : null}
        </div>
      </div>
    </li>
  )
}
