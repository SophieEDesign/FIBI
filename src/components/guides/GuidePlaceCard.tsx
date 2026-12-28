'use client'

import { useEffect, useRef, useState } from 'react'
import type { TravelGuidePlace } from '@/types/database'
import {
  foundOnLabel,
  guidePlaceLinks,
  parseGuidePlaceDescription,
  socialGuidePlatform,
  sourceCtaLabel,
  videoCtaLabel,
} from '@/lib/travel-guides-shared'
import { Button } from '@/components/ui/Button'

interface GuidePlaceCardProps {
  place: TravelGuidePlace
  index: number
  selected: boolean
  saving: boolean
  saved: boolean
  onSave: () => void
  onShowOnMap: () => void
  /** Wider card with the photo beside the text. */
  wide?: boolean
  /** Stretch across both grid columns. */
  span?: boolean
  /** Hide a reference link that is listed once for the whole guide. */
  hideReference?: boolean
}

export default function GuidePlaceCard({
  place,
  index,
  selected,
  saving,
  saved,
  onSave,
  onShowOnMap,
  wide = false,
  span = false,
  hideReference = false,
}: GuidePlaceCardProps) {
  const [expanded, setExpanded] = useState(false)
  const bodyRef = useRef<HTMLParagraphElement>(null)
  const { body, category, goodFor, tip } = parseGuidePlaceDescription(place.description)
  const [overflows, setOverflows] = useState(body.length > 180)

  useEffect(() => {
    const el = bodyRef.current
    if (!el || expanded) return
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [expanded, body])

  const location = [place.location_city, place.location_country].filter(Boolean).join(', ')
  const hasCoords =
    place.latitude != null &&
    place.longitude != null &&
    !Number.isNaN(Number(place.latitude))

  const { videoUrl, referenceUrl } = guidePlaceLinks(place)
  const platform =
    socialGuidePlatform(place.source_platform) ||
    (videoUrl ? socialGuidePlatform(videoUrl) : null)
  const bodyId = `place-${place.id}-body`

  return (
    <article
      id={`place-${place.id}`}
      className={`group relative flex scroll-mt-28 flex-col overflow-hidden rounded-2xl border border-guide-line bg-guide-card transition-colors duration-base ease-out hover:border-guide-line-strong ${
        selected ? 'ring-2 ring-sky-400' : ''
      } ${span ? 'sm:col-span-2' : ''} ${wide ? 'md:grid md:grid-cols-2' : ''}`}
    >
      <div
        className={`relative aspect-[16/10] overflow-hidden bg-guide-raised ${
          wide ? 'md:aspect-auto md:min-h-[300px]' : ''
        }`}
      >
        {place.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={place.image_url}
            alt={place.name}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-slow ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : (
          <div className="absolute inset-0 bg-guide-raised bg-aurora" />
        )}

        <div className="absolute left-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-night-950/85 text-sm font-semibold text-mist">
          {String(index).padStart(2, '0')}
        </div>

        {platform && (
          <span className="absolute right-3 top-3 z-10 rounded-full bg-night-950/85 px-2.5 py-1 text-xs font-medium text-mist">
            {foundOnLabel(platform)}
          </span>
        )}
      </div>

      <div className={`flex flex-1 flex-col gap-4 p-5 ${wide ? 'md:p-8' : ''}`}>
        <div>
          <h3
            className={`font-semibold tracking-[-0.02em] text-guide-text ${
              wide ? 'text-2xl md:text-3xl' : 'text-xl sm:text-2xl'
            }`}
          >
            {place.name}
          </h3>
          {location && <p className="mt-1 text-sm text-guide-muted">{location}</p>}
        </div>

        {(category || goodFor.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {category && (
              <span className="rounded-full bg-guide-accent-soft px-2.5 py-1 text-xs font-medium text-guide-accent">
                {category}
              </span>
            )}
            {goodFor.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-guide-line-strong px-2.5 py-1 text-xs text-guide-muted"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {body && (
          <div>
            <p
              ref={bodyRef}
              id={bodyId}
              className={`whitespace-pre-line text-[15px] leading-relaxed text-guide-muted ${
                expanded ? '' : wide ? 'line-clamp-3 md:line-clamp-5' : 'line-clamp-3'
              }`}
            >
              {body}
            </p>
            {(overflows || expanded) && (
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={bodyId}
                onClick={() => setExpanded((v) => !v)}
                className="mt-1 py-1 text-sm font-medium text-guide-accent underline-offset-4 hover:underline"
              >
                {expanded ? 'Show less' : 'Read more'}
                <span className="sr-only"> about {place.name}</span>
              </button>
            )}
          </div>
        )}

        {tip && (
          <p className="rounded-xl bg-guide-tip-bg px-4 py-3 text-sm leading-relaxed text-guide-text">
            <span className="font-semibold text-guide-tip-text">{tip.label}:</span> {tip.text}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          <Button
            type="button"
            variant={saved ? 'guide-secondary' : 'guide'}
            size="sm"
            className="!h-9"
            onClick={onSave}
            disabled={saving || saved}
          >
            {saved ? 'Saved' : saving ? 'Saving…' : 'Save place'}
          </Button>

          {hasCoords && (
            <Button type="button" variant="guide-secondary" size="sm" className="!h-9" onClick={onShowOnMap}>
              See on map
            </Button>
          )}

          {videoUrl && (
            <Button href={videoUrl} variant="guide-secondary" size="sm" className="!h-9">
              {videoCtaLabel(platform || place.source_platform)}
            </Button>
          )}

          {place.experience_slug && (
            <Button
              href={`/discover/${place.experience_slug}`}
              variant="guide-secondary"
              size="sm"
              className="!h-9"
            >
              Check cost
            </Button>
          )}

          {referenceUrl && !hideReference && (
            <a
              href={referenceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center px-2 text-[13px] font-medium text-guide-accent underline-offset-4 hover:underline"
            >
              {videoUrl ? 'View source' : sourceCtaLabel(place.source_platform)}
            </a>
          )}
        </div>
      </div>
    </article>
  )
}
