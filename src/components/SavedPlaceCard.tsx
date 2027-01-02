'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { SavedItem } from '@/types/database'
import { displayCaption, displayExperienceTitle } from '@/lib/utils'
import { getProxiedImageUrl } from '@/lib/image-proxy'
import { requestPersistThumbnail } from '@/lib/persist-thumbnail-client'
import EmbedPreview from '@/components/EmbedPreview'
import PreviewFallback from '@/components/PreviewFallback'
import { formatCategoryLabel } from '@/lib/category-labels'

/** A short label that appears above an icon button on hover or focus. */
function ButtonHint({ label }: { label: string }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute bottom-full right-0 z-20 mb-1 hidden whitespace-nowrap rounded-md bg-indigo-950 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity duration-fast group-hover/hint:opacity-100 group-focus-visible/hint:opacity-100 md:block"
    >
      {label}
    </span>
  )
}

interface SavedPlaceCardProps {
  item: SavedItem
  category?: string | null
  failedScreenshot?: boolean
  onScreenshotError?: () => void
  onToggleLiked: () => void
  onTogglePlanned: () => void
  onAddToTrip: (e: React.MouseEvent) => void
  layout?: 'vertical' | 'responsive'
  /** What it would cost from home. "Estimate my visit" when nobody has said. */
  price?: { label: string; tone: 'ok' | 'over' | 'neutral'; note?: string; href?: string } | null
}

function platformDotColor(platform: string | null | undefined): string {
  const p = (platform || '').toLowerCase()
  if (p.includes('tiktok')) return 'bg-orchid-400'
  if (p.includes('instagram')) return 'bg-gold-500'
  if (p.includes('youtube')) return 'bg-red-500'
  if (p.includes('facebook')) return 'bg-sky-500'
  return 'bg-sky-500'
}

function platformLabel(platform: string | null | undefined): string {
  const raw = (platform || '').trim()
  if (!raw) return 'Link'
  return raw.replace(/_/g, ' ')
}

function statusMeta(item: SavedItem): { label: string; className: string } {
  if (item.visited) {
    return {
      label: 'Been',
      className: 'bg-[color:var(--status-success-bg)] text-[color:var(--status-success-fg)]',
    }
  }
  if (item.planned) {
    return {
      label: 'Planned',
      className: 'bg-[color:var(--status-info-bg)] text-[color:var(--status-info-fg)]',
    }
  }
  if (item.liked) {
    return {
      label: 'Favourite',
      className: 'bg-gold-200 text-[color:var(--status-warn-fg)]',
    }
  }
  return {
    label: 'Saved for later',
    className: 'bg-orchid-200 text-orchid-600',
  }
}

export default function SavedPlaceCard({
  item,
  category,
  failedScreenshot = false,
  onScreenshotError,
  onToggleLiked,
  onTogglePlanned,
  onAddToTrip,
  layout = 'vertical',
  price = null,
}: SavedPlaceCardProps) {
  const displayTitle = displayExperienceTitle(item)
  const displayDescription = displayCaption(item.description)
  const locationLine =
    [item.location_city, item.location_country].filter(Boolean).join(', ') ||
    item.place_name ||
    item.formatted_address ||
    null
  const status = statusMeta(item)
  const isLiked = item.liked ?? false
  const isPlanned = item.planned ?? false
  const categoryLabel = formatCategoryLabel(category)
  const plannedLabel = isPlanned ? 'Remove planned' : 'Mark as planned'
  const likedLabel = isLiked ? 'Remove favourite' : 'Favourite'
  const planLabel = item.itinerary_id ? 'Change plan' : 'Add to plan'
  const [thumbFailed, setThumbFailed] = useState(false)
  const [hostedThumb, setHostedThumb] = useState<string | null>(null)

  useEffect(() => {
    setThumbFailed(false)
    setHostedThumb(null)
  }, [item.id])

  // Signed social CDN links expire. A stored one that still needs the proxy
  // is usually already dead, so pull a fresh preview instead of showing a broken image.
  const effectiveThumbnail = hostedThumb || item.thumbnail_url
  const thumbnailIsExpiredCdn = Boolean(
    effectiveThumbnail &&
      !hostedThumb &&
      getProxiedImageUrl(effectiveThumbnail)?.startsWith('/api/image-proxy')
  )

  return (
    <article className={`group relative overflow-hidden rounded-[22px] border border-[color:var(--border-subtle)] bg-white shadow-soft transition-[box-shadow,transform] duration-base ease-out hover:-translate-y-0.5 hover:shadow-soft-md ${layout === 'responsive' ? 'flex flex-row items-center gap-4 p-3 md:flex-col md:items-stretch md:gap-0 md:p-0' : 'flex flex-col'}`}>
      <Link href={`/item/${item.id}`} className={`relative block overflow-hidden bg-[color:var(--bg-inset)] ${layout === 'responsive' ? 'h-24 w-24 shrink-0 rounded-xl md:aspect-[4/5] md:h-auto md:w-full md:rounded-none' : 'aspect-[4/5]'}`}>
        {item.screenshot_url && !failedScreenshot ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.screenshot_url}
            alt={displayTitle}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-slow ease-out group-hover:scale-[1.03]"
            loading="lazy"
            onError={onScreenshotError}
          />
        ) : effectiveThumbnail && !thumbnailIsExpiredCdn && !thumbFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={getProxiedImageUrl(effectiveThumbnail) || effectiveThumbnail}
            alt={displayTitle}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-slow ease-out group-hover:scale-[1.03]"
            loading="lazy"
            onError={() => setThumbFailed(true)}
          />
        ) : (
          <div className="absolute inset-0 bg-fibi-brand-soft">
            <EmbedPreview
              url={item.url}
              thumbnailUrl={null}
              platform={item.platform}
              displayTitle={displayTitle}
              placeholder={
                <>
                  <div className={layout === 'responsive' ? 'md:hidden' : 'hidden'}>
                    <PreviewFallback url={item.url} label={item.place_name} compact />
                  </div>
                  <div className={layout === 'responsive' ? 'hidden md:block' : undefined}>
                    <PreviewFallback url={item.url} label={item.place_name} category={category || item.experience_kind} />
                  </div>
                </>
              }
              onImageResolved={(imageUrl) => {
                void requestPersistThumbnail(item.id, imageUrl).then((durable) => {
                  if (durable) {
                    setHostedThumb(durable)
                    setThumbFailed(false)
                  }
                })
              }}
            />
          </div>
        )}

        {/* Soft bottom scrim */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-indigo-950/20 to-transparent"
          aria-hidden
        />

        <span className="absolute left-2.5 top-2.5 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-[color:var(--surface-glass)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--text-primary)] backdrop-blur-[18px] backdrop-saturate-150">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${platformDotColor(item.platform)}`}
            aria-hidden
          />
          {platformLabel(item.platform)}
        </span>
      </Link>

      <div className="flex flex-1 flex-col gap-2.5 p-3.5 sm:p-4">
        <div className="min-w-0">
          <Link href={`/item/${item.id}`} className="block">
            <h3 className="truncate text-[15px] font-semibold tracking-[-0.018em] text-charcoal sm:text-base">
              {displayTitle}
            </h3>
          </Link>
          {displayDescription && displayDescription !== displayTitle && (
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[color:var(--text-tertiary)]">
                {displayDescription}
              </p>
            )}
          {locationLine && (
            <p className="mt-1 flex items-center gap-1 truncate text-xs text-[color:var(--text-tertiary)]">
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
              <span className="truncate">{locationLine}</span>
            </p>
          )}
        </div>

        {price ? (
          <Link
            href={price.href ?? `/item/${item.id}#cost`}
            className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
              price.tone === 'ok'
                ? 'bg-[color:var(--status-success-bg)] text-[color:var(--status-success-fg)]'
                : price.tone === 'over'
                  ? 'bg-[color:var(--status-warn-bg)] text-[color:var(--status-warn-fg)]'
                  : 'bg-[color:var(--bg-inset)] text-[color:var(--text-secondary)]'
            }`}
          >
            {price.label}
            {price.note ? <span className="font-normal opacity-80">{price.note}</span> : null}
          </Link>
        ) : null}

        <div className="mt-auto flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${status.className}`}
            >
              {status.label}
            </span>
            {categoryLabel && (
              <span className="inline-flex items-center rounded-full bg-[color:var(--bg-inset)] px-2.5 py-0.5 text-[11px] font-medium text-[color:var(--text-secondary)]">
                {categoryLabel}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={onTogglePlanned}
              className={`group/hint relative rounded-full p-1.5 transition-colors duration-fast ${
                isPlanned
                  ? 'text-orchid-400'
                  : 'text-[color:var(--text-tertiary)] hover:text-[color:var(--text-secondary)]'
              }`}
              aria-label={plannedLabel}
              title={plannedLabel}
              aria-pressed={isPlanned}
            >
              <ButtonHint label={plannedLabel} />
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={onToggleLiked}
              className={`group/hint relative rounded-full p-1.5 transition-colors duration-fast ${
                isLiked
                  ? 'text-gold-500'
                  : 'text-[color:var(--text-tertiary)] hover:text-[color:var(--text-secondary)]'
              }`}
              aria-label={likedLabel}
              title={likedLabel}
              aria-pressed={isLiked}
            >
              <ButtonHint label={likedLabel} />
              <svg
                className="h-4 w-4"
                fill={isLiked ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={onAddToTrip}
              className="group/hint relative rounded-full p-1.5 text-[color:var(--text-tertiary)] transition-colors duration-fast hover:text-[color:var(--text-secondary)]"
              aria-label={planLabel}
              title={planLabel}
            >
              <ButtonHint label={planLabel} />
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}
