'use client'

import { useEffect, useState } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import type { SavedItem } from '@/types/database'
import { displayExperienceTitle } from '@/lib/utils'
import { getProxiedImageUrl } from '@/lib/image-proxy'
import { requestPersistThumbnail } from '@/lib/persist-thumbnail-client'
import EmbedPreview from '@/components/EmbedPreview'
import { isVideoTypeItem } from '@/components/TripVideoViewer'

export type BoardGroup = { label: string; items: SavedItem[] }
export type BoardDisplay = { flat: SavedItem[] } | { groups: BoardGroup[] }

interface MoodboardGridProps {
  boardDisplay: BoardDisplay
  activeId: string | null
  onSelect: (item: SavedItem) => void
  onToggleIcon: (item: SavedItem, field: 'liked' | 'planned') => void
  onThumbnailPersisted?: (itemId: string, thumbnailUrl: string) => void
  isMobile: boolean
  /** When false, drag reorder is disabled (e.g. sorted/grouped view). */
  dragEnabled?: boolean
}

const gridClasses = (isOver: boolean, isMobile: boolean) =>
  `min-h-[200px] rounded-2xl p-4 transition-colors grid gap-3 sm:gap-4 ${isOver ? 'bg-gray-100' : ''} ${
    isMobile ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
  }`

export default function MoodboardGrid({
  boardDisplay,
  activeId,
  onSelect,
  onToggleIcon,
  onThumbnailPersisted,
  isMobile,
  dragEnabled = true,
}: MoodboardGridProps) {
  const { setNodeRef, isOver } = useDroppable({ id: 'moodboard', disabled: !dragEnabled })

  if ('flat' in boardDisplay) {
    return (
      <div ref={setNodeRef} className={gridClasses(isOver && dragEnabled, isMobile)}>
        {boardDisplay.flat.map((item) => (
          <MoodboardCardWrapper key={item.id} item={item} dragEnabled={dragEnabled}>
            <MoodboardCard
              item={item}
              isDragging={activeId === item.id}
              onSelect={() => onSelect(item)}
              onToggleIcon={onToggleIcon}
              onThumbnailPersisted={onThumbnailPersisted}
              dragEnabled={dragEnabled}
            />
          </MoodboardCardWrapper>
        ))}
      </div>
    )
  }

  return (
    <div ref={setNodeRef} className="space-y-8">
      {boardDisplay.groups.map((group) => (
        <div key={group.label} className="rounded-2xl border border-gray-200/80 bg-gray-50/50 p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-3 sm:mb-4">
            {group.label}
          </h3>
          <div className={gridClasses(false, isMobile)}>
            {group.items.map((item) => (
              <MoodboardCardWrapper key={item.id} item={item} dragEnabled={false}>
                <MoodboardCard
                  item={item}
                  isDragging={activeId === item.id}
                  onSelect={() => onSelect(item)}
                  onToggleIcon={onToggleIcon}
                  onThumbnailPersisted={onThumbnailPersisted}
                  dragEnabled={false}
                />
              </MoodboardCardWrapper>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function MoodboardCardWrapper({
  item,
  children,
  dragEnabled,
}: {
  item: SavedItem
  children: React.ReactNode
  dragEnabled: boolean
}) {
  const { setNodeRef } = useDroppable({ id: item.id, disabled: !dragEnabled })
  return (
    <div ref={setNodeRef} className="min-w-0">
      {children}
    </div>
  )
}

interface MoodboardCardProps {
  item: SavedItem
  isDragging: boolean
  onSelect: () => void
  onToggleIcon: (item: SavedItem, field: 'liked' | 'planned') => void
  onThumbnailPersisted?: (itemId: string, thumbnailUrl: string) => void
  dragEnabled: boolean
}

function MoodboardCard({
  item,
  isDragging,
  onSelect,
  onToggleIcon,
  onThumbnailPersisted,
  dragEnabled,
}: MoodboardCardProps) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: item.id,
    disabled: !dragEnabled,
  })
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined
  const title = displayExperienceTitle(item)
  const isLiked = item.liked ?? false
  const isPlanned = item.planned ?? false
  const both = isLiked && isPlanned
  const locationStr =
    item.formatted_address ||
    (item.location_city && item.location_country
      ? `${item.location_city}, ${item.location_country}`
      : item.location_city || item.location_country) ||
    null
  const [thumbFailed, setThumbFailed] = useState(false)

  useEffect(() => {
    setThumbFailed(false)
  }, [item.id, item.thumbnail_url, item.screenshot_url])

  const thumbnailIsExpiredCdn = Boolean(
    item.thumbnail_url && getProxiedImageUrl(item.thumbnail_url)?.startsWith('/api/image-proxy')
  )
  const showScreenshot = Boolean(item.screenshot_url)
  const showThumbnail = Boolean(item.thumbnail_url && !thumbnailIsExpiredCdn && !thumbFailed)

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(dragEnabled ? listeners : {})}
      {...(dragEnabled ? attributes : {})}
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
      }}
      className={`aspect-[4/5] bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm hover:shadow-md hover:border-gray-200 transition-all cursor-pointer flex flex-col min-w-0 ${
        isDragging ? 'opacity-50' : ''
      }`}
    >
      <div className="flex-1 min-h-0 relative bg-gray-100 overflow-hidden">
        {showScreenshot ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.screenshot_url!}
            alt={title}
            className="absolute inset-0 w-full h-full object-cover"
            loading="lazy"
          />
        ) : showThumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={getProxiedImageUrl(item.thumbnail_url) || item.thumbnail_url!}
            alt={title}
            className="absolute inset-0 w-full h-full object-cover"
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
              onImageResolved={(imageUrl) => {
                void requestPersistThumbnail(item.id, imageUrl).then((durable) => {
                  if (durable) onThumbnailPersisted?.(item.id, durable)
                })
              }}
            />
          </div>
        )}
        <div className="absolute top-2 right-2 flex items-center gap-1.5 z-10">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onToggleIcon(item, 'planned')
            }}
            className={`flex items-center justify-center w-6 h-6 rounded-full text-white transition-transform duration-200 hover:scale-110 active:scale-95 ${
              isPlanned ? 'bg-black/50' : 'bg-black/30 hover:bg-black/40'
            }`}
            aria-label={isPlanned ? 'Remove planned' : 'Mark as planned'}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={isPlanned ? 2.5 : 2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onToggleIcon(item, 'liked')
            }}
            className={`flex items-center justify-center rounded-full text-white transition-transform duration-200 hover:scale-110 active:scale-95 ${
              both ? 'w-5 h-5' : 'w-6 h-6'
            } ${isLiked ? 'bg-black/50' : 'bg-black/30 hover:bg-black/40'}`}
            aria-label={isLiked ? 'Remove liked' : 'Mark as liked'}
          >
            <svg
              className={both ? 'w-3.5 h-3.5' : 'w-5 h-5'}
              fill={isLiked ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
          </button>
        </div>
      </div>
      <div className="px-3 py-2 flex-shrink-0 border-t border-gray-100 space-y-0.5">
        <p className="text-sm font-medium text-gray-900 truncate">{title}</p>
        {isVideoTypeItem(item) ? (
          <span className="text-xs text-gray-500">{item.platform}</span>
        ) : locationStr ? (
          <p className="text-xs text-gray-500 truncate">{locationStr}</p>
        ) : null}
      </div>
    </div>
  )
}

/** Compact preview for DragOverlay */
export function MoodboardDragPreview({ item }: { item: SavedItem }) {
  const title = displayExperienceTitle(item)
  const imageUrl = item.screenshot_url || item.thumbnail_url
  return (
    <div className="aspect-[4/5] w-44 bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-lg opacity-95 flex flex-col">
      <div className="flex-1 min-h-0 relative bg-gray-100">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={getProxiedImageUrl(imageUrl) || imageUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
        ) : null}
      </div>
      <div className="px-3 py-2 border-t border-gray-100">
        <p className="text-sm font-medium text-gray-900 truncate">{title}</p>
      </div>
    </div>
  )
}
