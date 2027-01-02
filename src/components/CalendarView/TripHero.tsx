'use client'

import { useState } from 'react'
import { getProxiedImageUrl } from '@/lib/image-proxy'
import type { Itinerary } from '@/types/database'
import { formatTripDates, hasInvertedDates, planTypeLabel, TRIP_COVER_GRADIENT } from '@/lib/trip-board-meta'
import ShareeAvatars, { type ShareePerson } from '@/components/ShareeAvatars'
import { STATUS_BADGE } from '@/components/PublicBoardDirectoryBar'
import { PlansIcon, type PlansIconName } from './icons'
import { focusRing, iconButton, primaryButton } from './styles'
import { TripMoreMenu, TripSharePopover } from './TripSharePopover'

function sharingStatus(
  trip: Itinerary,
  isOwner: boolean,
  shareUrl: string | null,
  collaborators: number
): { icon: PlansIconName; label: string } {
  if (trip.published_at) {
    const status = trip.directory_status || 'unlisted'
    return {
      icon: 'globe',
      label: status === 'unlisted' ? 'Public board link on' : (STATUS_BADGE[status] ?? STATUS_BADGE.unlisted).label,
    }
  }
  if (!isOwner) return { icon: 'people', label: 'Shared with you' }
  if (collaborators > 0) {
    return { icon: 'people', label: `Shared with ${collaborators} ${collaborators === 1 ? 'person' : 'people'}` }
  }
  if (shareUrl) return { icon: 'link', label: 'Shared link on' }
  return { icon: 'lock', label: 'Private' }
}

export default function TripHero({
  trip,
  isOwner,
  coverUrl,
  locationHint,
  placeCount,
  collaborators,
  shareUrl,
  publishing,
  uploadingCover,
  showInviteHint,
  onEditDates,
  onInvite,
  onDismissInviteHint,
  onCopyLink,
  onStopSharing,
  onPublish,
  onOpenCollectionSettings,
  onChangeCover,
  onDelete,
}: {
  trip: Itinerary
  isOwner: boolean
  coverUrl: string | null
  locationHint?: string | null
  placeCount: number
  collaborators: ShareePerson[]
  shareUrl: string | null
  publishing: boolean
  uploadingCover: boolean
  showInviteHint: boolean
  onEditDates: () => void
  onInvite: () => void
  onDismissInviteHint: () => void
  onCopyLink: () => void
  onStopSharing: () => void
  onPublish: () => void
  onOpenCollectionSettings: () => void
  onChangeCover: () => void
  onDelete: () => void
}) {
  const [menu, setMenu] = useState<'share' | 'more' | null>(null)
  const [failedCover, setFailedCover] = useState<string | null>(null)
  const cover = coverUrl && coverUrl !== failedCover ? getProxiedImageUrl(coverUrl) || coverUrl : null
  const dates = formatTripDates(trip.start_date, trip.end_date)
  const checkDates = isOwner && hasInvertedDates(trip.start_date, trip.end_date)
  const status = sharingStatus(trip, isOwner, shareUrl, collaborators.length)
  const avatar = collaborators.length > 0

  return (
    <section
      aria-labelledby="trip-title"
      className="relative flex min-h-[360px] items-end rounded-3xl md:min-h-[336px]"
    >
      <div className="absolute inset-0 overflow-hidden rounded-3xl bg-indigo-900" aria-hidden>
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" onError={() => setFailedCover(coverUrl)} className="h-full w-full object-cover object-[50%_35%]" />
        ) : (
          <div className={`h-full w-full ${TRIP_COVER_GRADIENT}`} />
        )}
        <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(10,10,28,0.95)_0%,rgba(10,10,28,0.78)_45%,rgba(10,10,28,0.05)_90%)] md:bg-[linear-gradient(to_top,rgba(10,10,28,0.94)_0%,rgba(10,10,28,0.74)_38%,rgba(10,10,28,0)_82%)]" />
      </div>

      <div className="relative flex w-full flex-wrap items-end justify-between gap-5 p-4 sm:p-7">
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2 text-white">
          <span className="w-fit rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-white backdrop-blur-sm">
            {planTypeLabel(trip)}
          </span>
          <h1
            id="trip-title"
            className="break-words text-balance text-[32px] font-semibold leading-[1.08] tracking-[-0.03em] text-white md:text-[44px]"
          >
            {trip.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-[18px] gap-y-1 text-sm text-white/90 sm:text-[15px]">
            {isOwner ? (
              <button
                type="button"
                onClick={onEditDates}
                className={`inline-flex min-h-11 items-center gap-2 rounded-lg text-white underline-offset-4 ${
                  dates ? 'hover:underline' : 'underline'
                } ${focusRing}`}
                title={dates ? 'Change trip dates' : undefined}
              >
                <PlansIcon name="calendar" />
                {dates ?? 'Set trip dates'}
              </button>
            ) : dates ? (
              <span className="inline-flex items-center gap-2">
                <PlansIcon name="calendar" />
                {dates}
              </span>
            ) : null}
            {checkDates ? (
              <button
                type="button"
                onClick={onEditDates}
                className={`inline-flex min-h-9 items-center rounded-full border border-white/30 bg-white/15 px-3 text-sm font-medium text-white hover:bg-white/25 ${focusRing}`}
              >
                Check dates
              </button>
            ) : null}
            {!cover && locationHint ? <span>{locationHint}</span> : null}
            <span className="inline-flex items-center gap-2">
              <PlansIcon name="pin" />
              {placeCount} {placeCount === 1 ? 'place' : 'places'}
            </span>
            <span className="inline-flex items-center gap-2">
              <PlansIcon name={status.icon} />
              {status.label}
            </span>
          </div>
        </div>

        {(isOwner || avatar || trip.published_at) && (
          <div className="flex max-w-full flex-col items-start gap-2 md:ml-auto md:items-end">
            {isOwner && showInviteHint && (
              <div className="flex max-w-full items-center gap-1 rounded-full border border-[color:var(--border-default)] bg-[color:var(--surface-glass)] pl-4 text-xs text-[color:var(--text-primary)] backdrop-blur-md">
                <p className="min-w-0 py-1.5">Invite a friend to add places and plan together.</p>
                <button
                  type="button"
                  onClick={onDismissInviteHint}
                  aria-label="Dismiss"
                  className={`${iconButton} text-secondary hover:text-[color:var(--text-primary)]`}
                >
                  <PlansIcon name="close" className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <div className={`flex flex-wrap items-center gap-2 md:relative ${menu ? 'md:z-20' : ''}`}>
              {avatar && <ShareeAvatars people={collaborators} max={3} size="md" className="w-full sm:mr-1 sm:w-auto" />}
              {isOwner && (
                <button type="button" onClick={onInvite} className={primaryButton}>
                  <PlansIcon name="userPlus" className="hidden h-4 w-4 sm:block" />
                  Invite someone
                </button>
              )}
              {(isOwner || !!trip.published_at) && (
                <TripSharePopover
                  trip={trip}
                  isOwner={isOwner}
                  open={menu === 'share'}
                  onOpenChange={(next) => setMenu(next ? 'share' : null)}
                  shareUrl={shareUrl}
                  publishing={publishing}
                  onCopyLink={onCopyLink}
                  onStopSharing={onStopSharing}
                  onTogglePublish={onPublish}
                  onOpenCollectionSettings={onOpenCollectionSettings}
                />
              )}
              {isOwner && (
                <TripMoreMenu
                  open={menu === 'more'}
                  onOpenChange={(next) => setMenu(next ? 'more' : null)}
                  uploadingCover={uploadingCover}
                  onChangeCover={onChangeCover}
                  onDelete={onDelete}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
