'use client'

import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import type { SavedItem } from '@/types/database'
import { displayExperienceTitle } from '@/lib/utils'
import { getProxiedImageUrl } from '@/lib/image-proxy'
import { requestPersistThumbnail } from '@/lib/persist-thumbnail-client'
import EmbedPreview from '@/components/EmbedPreview'
import { isVideoTypeItem } from '@/components/TripVideoViewer'
import { PlansIcon } from './icons'
import { focusRing, iconButton } from './styles'
import { formatPlaceWhen } from '@/lib/trip-board-meta'

export type BoardGroup = { label: string; items: SavedItem[] }
export type BoardDisplay = { flat: SavedItem[] } | { groups: BoardGroup[] }

type ToggleField = 'liked' | 'planned'

interface MoodboardGridProps {
  boardDisplay: BoardDisplay
  placeNumbers: Map<string, number>
  userId: string
  activeId: string | null
  onSelect: (item: SavedItem) => void
  onToggleIcon: (item: SavedItem, field: ToggleField) => void
  onRemoveFromTrip: (item: SavedItem) => void
  onThumbnailPersisted?: (itemId: string, thumbnailUrl: string) => void
  onAddPhoto: (item: SavedItem, file: File) => Promise<void>
}

const gridClass = 'grid grid-cols-2 content-start gap-3 sm:grid-cols-[repeat(auto-fill,minmax(210px,1fr))] sm:gap-4'

export default function MoodboardGrid({
  boardDisplay,
  placeNumbers,
  userId,
  activeId,
  onSelect,
  onToggleIcon,
  onRemoveFromTrip,
  onThumbnailPersisted,
  onAddPhoto,
}: MoodboardGridProps) {
  const { setNodeRef, isOver } = useDroppable({ id: 'moodboard' })

  const renderCard = (item: SavedItem) => (
    <MoodboardCardWrapper key={item.id} item={item}>
      <MoodboardCard
        item={item}
        number={placeNumbers.get(item.id)}
        isDragging={activeId === item.id}
        onSelect={() => onSelect(item)}
        onToggleIcon={onToggleIcon}
        onRemoveFromTrip={() => onRemoveFromTrip(item)}
        onThumbnailPersisted={onThumbnailPersisted}
        onAddPhoto={item.user_id === userId ? (file) => onAddPhoto(item, file) : undefined}
      />
    </MoodboardCardWrapper>
  )

  const dropTint = isOver ? 'bg-[color:var(--accent-soft)]' : ''

  if ('flat' in boardDisplay) {
    return (
      <div ref={setNodeRef} className={`min-h-[200px] rounded-2xl transition-colors ${gridClass} ${dropTint}`}>
        {boardDisplay.flat.map(renderCard)}
      </div>
    )
  }

  return (
    <div ref={setNodeRef} className={`space-y-6 rounded-2xl transition-colors ${dropTint}`}>
      {boardDisplay.groups.map((group) => (
        <div key={group.label}>
          <h2 className="mb-3 text-lg font-medium leading-snug text-[color:var(--text-primary)]">{group.label}</h2>
          <div className={gridClass}>{group.items.map(renderCard)}</div>
        </div>
      ))}
    </div>
  )
}

function MoodboardCardWrapper({ item, children }: { item: SavedItem; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: item.id })
  return (
    <div ref={setNodeRef} className="min-w-0">
      {children}
    </div>
  )
}

export function PlacePlaceholder({ children }: { children?: ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[linear-gradient(135deg,rgba(88,184,248,0.38)_0%,rgba(200,136,216,0.34)_55%,rgba(232,184,8,0.28)_100%)] pt-6 text-[color:var(--text-primary)]">
      <PlansIcon name="pin" className="h-7 w-7" strokeWidth={1.6} />
      {children}
    </div>
  )
}

/** Keep taps on card controls from starting a drag. */
const stopDrag = {
  onPointerDown: (e: SyntheticEvent) => e.stopPropagation(),
  onTouchStart: (e: SyntheticEvent) => e.stopPropagation(),
}

function MoodboardCard({
  item,
  number,
  isDragging,
  onSelect,
  onToggleIcon,
  onRemoveFromTrip,
  onThumbnailPersisted,
  onAddPhoto,
}: {
  item: SavedItem
  number?: number
  isDragging: boolean
  onSelect: () => void
  onToggleIcon: (item: SavedItem, field: ToggleField) => void
  onRemoveFromTrip: () => void
  onThumbnailPersisted?: (itemId: string, thumbnailUrl: string) => void
  onAddPhoto?: (file: File) => Promise<void>
}) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: item.id,
    attributes: { role: 'group' },
  })
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined
  const title = displayExperienceTitle(item)
  const isLiked = item.liked ?? false
  const isPlanned = item.planned ?? false
  const isVisited = item.visited ?? false
  const locationStr = item.location_city || item.location_country || item.formatted_address || null
  const eventDates = formatPlaceWhen(item.event_start_date, item.event_end_date, item.recurrence_note)
  const [thumbFailed, setThumbFailed] = useState(false)
  const [uploading, setUploading] = useState(false)
  const photoInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setThumbFailed(false)
  }, [item.id, item.thumbnail_url, item.screenshot_url])

  // Signed social CDN links expire. Prefer hosted screenshots / thumbs, then pull a
  // fresh preview and rehost it so the board keeps a durable image.
  const thumbnailIsExpiredCdn = Boolean(
    item.thumbnail_url && getProxiedImageUrl(item.thumbnail_url)?.startsWith('/api/image-proxy')
  )
  const showScreenshot = Boolean(item.screenshot_url)
  const showThumbnail = Boolean(item.thumbnail_url && !thumbnailIsExpiredCdn && !thumbFailed)

  const placeholder = (
    <PlacePlaceholder>
      {onAddPhoto && (
        <button
          type="button"
          {...stopDrag}
          disabled={uploading}
          aria-label={uploading ? `Adding a photo of ${title}` : `Add a photo of ${title}`}
          onClick={(e) => {
            e.stopPropagation()
            photoInputRef.current?.click()
          }}
          className={`min-h-11 whitespace-nowrap rounded-full border border-[color:var(--border-strong)] bg-[color:var(--surface-glass)] px-3 text-xs font-medium text-[color:var(--text-primary)] backdrop-blur-md sm:px-4 sm:text-sm disabled:opacity-60 ${focusRing}`}
        >
          {uploading ? 'Adding…' : 'Add a photo'}
        </button>
      )}
    </PlacePlaceholder>
  )

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      aria-label={title}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && e.key === 'Enter') onSelect()
      }}
      onClick={(e) => { e.stopPropagation(); onSelect() }}
      className={`flex h-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl border border-[color:var(--border-subtle)] bg-[color:var(--surface-card)] text-[color:var(--text-primary)] transition-[border-color,box-shadow] duration-fast hover:border-accent hover:shadow-soft ${isDragging ? 'opacity-50' : ''}`}
    >
      {onAddPhoto && (
        <input
          ref={photoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          tabIndex={-1}
          aria-hidden
          onClick={(e) => e.stopPropagation()}
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            setUploading(true)
            try {
              await onAddPhoto(file)
            } finally {
              setUploading(false)
            }
          }}
        />
      )}
      <div className="relative aspect-square w-full shrink-0 overflow-hidden bg-[color:var(--bg-inset)]">
        {showScreenshot ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.screenshot_url!} alt={title} className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
        ) : showThumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={getProxiedImageUrl(item.thumbnail_url) || item.thumbnail_url!}
            alt={title}
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
            onError={() => setThumbFailed(true)}
          />
        ) : (
          <div className="absolute inset-0">
            <EmbedPreview
              url={item.url}
              thumbnailUrl={null}
              platform={item.platform}
              displayTitle={title}
              placeholder={placeholder}
              onImageResolved={(imageUrl) => {
                void requestPersistThumbnail(item.id, imageUrl).then((durable) => {
                  if (durable) onThumbnailPersisted?.(item.id, durable)
                })
              }}
            />
          </div>
        )}
        {number != null && (
          <span
            className="pointer-events-none absolute left-2.5 top-2.5 z-10 grid h-[30px] min-w-[30px] place-items-center rounded-full border-2 border-white bg-sky-600 px-1 text-sm font-semibold leading-none text-white shadow-pin"
            role="img"
            aria-label={`Place ${number}`}
          >
            {number}
          </span>
        )}
        <button
          type="button"
          {...stopDrag}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onToggleIcon(item, 'liked')
          }}
          className={`${iconButton} group absolute right-1 top-1 z-10`}
          aria-label={isLiked ? 'Remove liked' : 'Mark as liked'}
        >
          <span className="grid h-[34px] w-[34px] place-items-center rounded-full bg-indigo-950/60 transition-transform duration-fast group-hover:scale-105">
            <PlansIcon name="heart" filled={isLiked} className={`h-[18px] w-[18px] ${isLiked ? 'text-gold-400' : 'text-white'}`} />
          </span>
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-1 px-3 pb-1.5 pt-3 sm:px-3.5 sm:pb-2 sm:pt-3.5">
        <div className="flex-1">
          <h3
            className={`line-clamp-2 break-words text-[15px] font-medium leading-[1.3] sm:text-base ${
              isVisited ? 'text-secondary line-through' : ''
            }`}
          >
            {title}
          </h3>
          {isVisited ? (
            <p className="mt-0.5 text-xs text-orchid-500">Crossed off</p>
          ) : locationStr ? (
            <p className="mt-0.5 truncate text-sm text-secondary">{locationStr}</p>
          ) : isVideoTypeItem(item) ? (
            <p className="mt-0.5 truncate text-sm text-secondary">{item.platform}</p>
          ) : null}
          {eventDates ? (
            <p className="mt-0.5 truncate text-sm text-secondary">{eventDates}</p>
          ) : null}
        </div>
        <div className="flex items-center justify-between gap-0.5">
          <button
            type="button"
            {...stopDrag}
            aria-pressed={isPlanned}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onToggleIcon(item, 'planned')
            }}
            className={`-ml-2 inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-full px-2 text-left text-[13px] leading-tight transition-colors duration-fast hover:bg-[color:var(--surface-card-hover)] sm:text-sm ${
              isPlanned ? 'font-medium text-[color:var(--status-success-fg)]' : 'text-secondary'
            } ${focusRing}`}
          >
            <PlansIcon name="check" strokeWidth={isPlanned ? 2.5 : 1.9} />
            <span>{isPlanned ? 'Planned' : 'Mark as planned'}</span>
          </button>
          <button
            type="button"
            {...stopDrag}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onRemoveFromTrip()
            }}
            className={`${iconButton} -mr-2.5 text-secondary hover:text-[color:var(--status-danger-fg)]`}
            aria-label="Remove from plan"
            title="Remove from plan"
          >
            <PlansIcon name="close" />
          </button>
        </div>
      </div>
    </div>
  )
}
