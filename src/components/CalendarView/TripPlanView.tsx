'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Itinerary, SavedItem } from '@/types/database'
import { displayExperienceTitle } from '@/lib/utils'
import { formatPlaceWhen, formatTripDates } from '@/lib/trip-board-meta'
import { getProxiedImageUrl } from '@/lib/image-proxy'
import {
  UNPLANNED_DAY,
  buildPlanDayTabs,
  dayDropId,
  dayLabel,
  itemDayKey,
  parseDayDropId,
  sortTripPlacesByDay,
  tripDayKeys,
  type TripDayKey,
} from '@/lib/trip-days'
import { assignPlannedDate, movePlaceToDay } from '@/lib/trip-place-writes'
import { createClient } from '@/lib/supabase/client'
import { MAP_STYLE, useGoogleMaps } from '@/components/SharedItineraryView'
import AssignDayModal from '@/components/CalendarView/AssignDayModal'
import { TripRouteLink } from '@/components/CalendarView/TripRouteMap'
import Link from 'next/link'

type GoogleMapsMap = any
type GoogleMapsMarker = any

function toLatLng(item: SavedItem): { lat: number; lng: number } | null {
  const lat = typeof item.latitude === 'string' ? parseFloat(item.latitude) : Number(item.latitude)
  const lng = typeof item.longitude === 'string' ? parseFloat(item.longitude) : Number(item.longitude)
  if (item.latitude == null || item.longitude == null || !isFinite(lat) || !isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { lat, lng }
}

interface TripPlanViewProps {
  trip: Itinerary
  places: SavedItem[]
  setItems: (updater: (prev: SavedItem[]) => SavedItem[]) => void
  onSelectItem: (item: SavedItem) => void
  onReload: () => void
  onRequestEditDates: () => void
  canEdit: boolean
}

export default function TripPlanView({
  trip,
  places,
  setItems,
  onSelectItem,
  onReload,
  onRequestEditDates,
  canEdit,
}: TripPlanViewProps) {
  const supabase = createClient()
  const [activeDay, setActiveDay] = useState<string>('all')
  const [activeId, setActiveId] = useState<string | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [assignItemId, setAssignItemId] = useState<string | null>(null)
  const [assignSaving, setAssignSaving] = useState(false)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } })
  )

  const orderedItems = useMemo(() => sortTripPlacesByDay(places), [places])
  const numberById = useMemo(
    () => new Map(orderedItems.map((item, i) => [item.id, i + 1])),
    [orderedItems]
  )
  const dayTabs = useMemo(
    () => buildPlanDayTabs(places, trip.start_date, trip.end_date),
    [places, trip.start_date, trip.end_date]
  )
  const hasDateRange = tripDayKeys(trip.start_date, trip.end_date).length > 0
  const hasAnyPlanned = places.some((p) => !!p.planned_date)

  const visibleItems = useMemo(() => {
    if (activeDay === 'all') return orderedItems
    return orderedItems.filter((item) => itemDayKey(item) === activeDay)
  }, [orderedItems, activeDay])

  const draggedItem = activeId ? orderedItems.find((i) => i.id === activeId) ?? null : null
  const assignItem = assignItemId ? orderedItems.find((i) => i.id === assignItemId) ?? null : null

  const handleAssignDay = async (dayKey: TripDayKey) => {
    if (!assignItem || !canEdit || assignSaving) return
    const dateStr = dayKey === UNPLANNED_DAY ? null : dayKey
    if (itemDayKey(assignItem) === dayKey) {
      setAssignItemId(null)
      return
    }
    setAssignSaving(true)
    try {
      await assignPlannedDate({
        supabase,
        items: places,
        setItems,
        itemId: assignItem.id,
        dateStr,
        itineraryId: trip.id,
        onError: onReload,
      })
      setAssignItemId(null)
    } finally {
      setAssignSaving(false)
    }
  }

  const mapsLoaded = useGoogleMaps()
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<GoogleMapsMap | null>(null)
  const markersRef = useRef<Map<string, GoogleMapsMarker>>(new Map())
  const hasMappable = orderedItems.some((item) => toLatLng(item))
  const canMap = hasMappable && !!process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY

  useEffect(() => {
    if (!mapsLoaded || !canMap || !mapRef.current || mapInstanceRef.current) return
    mapInstanceRef.current = new window.google.maps.Map(mapRef.current, {
      zoom: 12,
      center: { lat: 20, lng: 0 },
      styles: MAP_STYLE,
      disableDefaultUI: true,
      zoomControl: true,
      gestureHandling: 'greedy',
      clickableIcons: false,
    })
  }, [mapsLoaded, canMap])

  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || !window.google?.maps) return
    markersRef.current.forEach((marker) => marker.setMap(null))
    markersRef.current.clear()

    const bounds = new window.google.maps.LatLngBounds()
    let framed = 0
    orderedItems.forEach((item) => {
      const pos = toLatLng(item)
      if (!pos) return
      const inDay = activeDay === 'all' || itemDayKey(item) === activeDay
      const active = highlightId === item.id
      const marker = new window.google.maps.Marker({
        position: pos,
        map,
        title: displayExperienceTitle(item),
        label: {
          text: String(numberById.get(item.id) ?? ''),
          color: '#FFFFFF',
          fontSize: '12px',
          fontWeight: '600',
        },
        icon: {
          path: window.google.maps.SymbolPath?.CIRCLE ?? 0,
          scale: active ? 15 : 12,
          fillColor: inDay ? (active ? '#1B80C7' : '#2E9EE8') : '#A3A3A3',
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2.5,
        },
        zIndex: active ? 3 : inDay ? 2 : 1,
      })
      marker.addListener('click', () => {
        setHighlightId(item.id)
        document.getElementById(`plan-item-${item.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      })
      markersRef.current.set(item.id, marker)
      if (inDay) {
        bounds.extend(pos)
        framed++
      }
    })
    if (framed === 1) {
      map.setCenter(bounds.getCenter())
      map.setZoom(15)
    } else if (framed > 1) {
      map.fitBounds(bounds, { top: 48, bottom: 32, left: 32, right: 32 })
    }
  }, [orderedItems, activeDay, highlightId, numberById, mapsLoaded, canMap])

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string)
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    setActiveId(null)
    if (!over || !canEdit) return

    const itemId = active.id as string
    const overId = String(over.id)

    let targetDay: TripDayKey | null = parseDayDropId(overId)
    let overItemId: string | null = null

    if (!targetDay) {
      // Dropped on another place
      const overItem = orderedItems.find((i) => i.id === overId)
      if (overItem) {
        targetDay = itemDayKey(overItem)
        overItemId = overItem.id
      }
    }

    // When filtering a single day, dropping on the list zone means that day
    if (!targetDay && activeDay !== 'all' && overId === dayDropId(activeDay as TripDayKey)) {
      targetDay = activeDay as TripDayKey
    }

    if (!targetDay) return

    const current = orderedItems.find((i) => i.id === itemId)
    if (!current) return
    if (itemDayKey(current) === targetDay && overItemId === itemId) return

    await movePlaceToDay({
      supabase,
      items: places,
      setItems,
      itineraryId: trip.id,
      itemId,
      targetDay,
      overItemId,
      onError: onReload,
    })
  }

  const tabList = [
    { key: 'all', label: 'All', count: orderedItems.length },
    ...dayTabs,
  ]

  return (
    <div className="space-y-4">
      {!hasDateRange && (
        <div className="rounded-2xl border border-gray-200 bg-white px-4 py-5 text-center sm:text-left sm:flex sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-charcoal">Add trip dates to plan day by day.</p>
            <p className="text-sm text-secondary mt-1">You can still organise places below once dates are set.</p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={onRequestEditDates}
              className="mt-3 sm:mt-0 inline-flex items-center justify-center px-4 py-2 rounded-full bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors"
            >
              Set trip dates
            </button>
          )}
        </div>
      )}

      {canMap && (
        <div className="relative w-full h-48 sm:h-56 rounded-2xl overflow-hidden border border-gray-200 bg-gray-100">
          <div ref={mapRef} className="absolute inset-0" />
        </div>
      )}
      <TripRouteLink places={visibleItems} />

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-thin">
        {tabList.map((d) => (
          <button
            key={d.key}
            type="button"
            onClick={() => setActiveDay(d.key)}
            aria-pressed={activeDay === d.key}
            className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              activeDay === d.key
                ? 'bg-night-900 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {d.label}
            <span className="ml-1.5 opacity-70">{d.count}</span>
          </button>
        ))}
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        {activeDay === 'all' ? (
          <div className="space-y-6">
            {dayTabs.map((tab) => {
              const dayItems = orderedItems.filter((i) => itemDayKey(i) === tab.key)
              return (
                <DayDropSection
                  key={tab.key}
                  dayKey={tab.key}
                  label={tab.label}
                  items={dayItems}
                  numberById={numberById}
                  activeId={activeId}
                  highlightId={highlightId}
                  canEdit={canEdit}
                  onSelect={(item) => {
                    setHighlightId(item.id)
                    onSelectItem(item)
                  }}
                  onFocus={(item) => {
                    setHighlightId(item.id)
                    const pos = toLatLng(item)
                    if (pos) mapInstanceRef.current?.panTo(pos)
                  }}
                  onAssignDay={(item) => {
                    setHighlightId(item.id)
                    setAssignItemId(item.id)
                  }}
                />
              )
            })}
          </div>
        ) : (
          <DayDropSection
            dayKey={activeDay as TripDayKey}
            label={dayLabel(activeDay as TripDayKey)}
            items={visibleItems}
            numberById={numberById}
            activeId={activeId}
            highlightId={highlightId}
            canEdit={canEdit}
            hideHeading
            onSelect={(item) => {
              setHighlightId(item.id)
              onSelectItem(item)
            }}
            onFocus={(item) => {
              setHighlightId(item.id)
              const pos = toLatLng(item)
              if (pos) mapInstanceRef.current?.panTo(pos)
            }}
            onAssignDay={(item) => {
              setHighlightId(item.id)
              setAssignItemId(item.id)
            }}
          />
        )}

        <DragOverlay>
          {draggedItem ? <PlanRowPreview item={draggedItem} number={numberById.get(draggedItem.id)} /> : null}
        </DragOverlay>
      </DndContext>

      {assignItem && canEdit && (
        <AssignDayModal
          item={assignItem}
          dayTabs={dayTabs}
          currentDay={itemDayKey(assignItem)}
          onAssign={handleAssignDay}
          onClose={() => {
            if (!assignSaving) setAssignItemId(null)
          }}
          onRequestEditDates={onRequestEditDates}
          saving={assignSaving}
        />
      )}

      {hasAnyPlanned && (
        <div className="pt-2">
          <a
            href={`/api/calendar/download?itinerary_id=${encodeURIComponent(trip.id)}`}
            className="text-sm text-secondary hover:text-charcoal underline-offset-2 hover:underline"
          >
            Download calendar (.ics)
          </a>
        </div>
      )}

      {places.length === 0 && (
        <div className="text-center py-12">
          <p className="text-base text-charcoal mb-2">No places on this plan yet.</p>
          <p className="text-sm text-secondary mb-6">Add a place to start planning.</p>
          <Link
            href={`/app/add?itinerary_id=${trip.id}`}
            className="inline-block bg-accent text-white px-6 py-2.5 rounded-full text-sm font-medium hover:bg-accent-hover transition-colors"
          >
            Add a place
          </Link>
        </div>
      )}
    </div>
  )
}

function DayDropSection({
  dayKey,
  label,
  items,
  numberById,
  activeId,
  highlightId,
  canEdit,
  hideHeading,
  onSelect,
  onFocus,
  onAssignDay,
}: {
  dayKey: TripDayKey
  label: string
  items: SavedItem[]
  numberById: Map<string, number>
  activeId: string | null
  highlightId: string | null
  canEdit: boolean
  hideHeading?: boolean
  onSelect: (item: SavedItem) => void
  onFocus: (item: SavedItem) => void
  onAssignDay: (item: SavedItem) => void
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: dayDropId(dayKey),
    disabled: !canEdit,
  })

  return (
    <section
      ref={setNodeRef}
      className={`rounded-2xl border transition-colors ${
        isOver ? 'border-sky-400 bg-sky-50/60' : 'border-gray-200 bg-white'
      } p-3 sm:p-4`}
    >
      {!hideHeading && (
        <h3 className="text-sm font-semibold text-charcoal mb-3 flex items-center justify-between">
          <span>{label}</span>
          <span className="text-secondary font-normal">{items.length}</span>
        </h3>
      )}
      {items.length === 0 ? (
        <p className="text-sm text-secondary py-6 text-center">
          {dayKey === UNPLANNED_DAY
            ? 'Everything on this plan has a day.'
            : canEdit
              ? hideHeading
                ? 'No places on this day yet. Open All, then tap Add day on a place.'
                : 'No places on this day yet. Tap Add day on a place below.'
              : 'No places on this day yet.'}
        </p>
      ) : (
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ul className="space-y-2">
            {items.map((item) => (
              <PlanPlaceRow
                key={item.id}
                item={item}
                number={numberById.get(item.id) ?? 0}
                isDragging={activeId === item.id}
                isHighlighted={highlightId === item.id}
                canEdit={canEdit}
                onSelect={() => onSelect(item)}
                onFocus={() => onFocus(item)}
                onAssignDay={() => onAssignDay(item)}
              />
            ))}
          </ul>
        </SortableContext>
      )}
    </section>
  )
}

function PlanPlaceRow({
  item,
  number,
  isDragging,
  isHighlighted,
  canEdit,
  onSelect,
  onFocus,
  onAssignDay,
}: {
  item: SavedItem
  number: number
  isDragging: boolean
  isHighlighted: boolean
  canEdit: boolean
  onSelect: () => void
  onFocus: () => void
  onAssignDay: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: item.id,
    disabled: !canEdit,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }
  const title = displayExperienceTitle(item)
  const imageUrl = item.screenshot_url || item.thumbnail_url
  const locationStr =
    item.place_name ||
    item.formatted_address ||
    (item.location_city && item.location_country
      ? `${item.location_city}, ${item.location_country}`
      : item.location_city || item.location_country) ||
    null
  const eventDates = formatPlaceWhen(item.event_start_date, item.event_end_date, item.recurrence_note)

  return (
    <li
      id={`plan-item-${item.id}`}
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-2 sm:gap-3 rounded-xl border px-2.5 py-2 bg-white transition-shadow ${
        isHighlighted ? 'border-sky-400 shadow-sm' : 'border-gray-100'
      } ${isDragging ? 'opacity-40' : 'hover:border-gray-200'}`}
    >
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3 text-left cursor-pointer"
        onClick={() => {
          onFocus()
          onSelect()
        }}
      >
        <span className="flex-shrink-0 w-6 h-6 rounded-full bg-night-900 text-white text-xs font-semibold flex items-center justify-center">
          {number}
        </span>
        <div className="w-12 h-12 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={getProxiedImageUrl(imageUrl) || imageUrl}
              alt=""
              className="w-full h-full object-cover"
            />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-charcoal truncate">{title}</p>
          {locationStr && <p className="text-xs text-secondary truncate">{locationStr}</p>}
          {eventDates && <p className="text-xs text-secondary truncate">{eventDates}</p>}
        </div>
      </button>
      {canEdit && (
        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              onFocus()
              onAssignDay()
            }}
            className="rounded-lg px-2 py-1.5 text-xs font-medium text-accent hover:bg-sky-50 transition-colors"
            aria-label={`Choose a day for ${title}`}
          >
            Add day
          </button>
          <button
            type="button"
            className="p-1.5 text-gray-300 hover:text-gray-500 cursor-grab active:cursor-grabbing touch-none"
            aria-label={`Drag to reorder ${title}`}
            {...listeners}
            {...attributes}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" />
            </svg>
          </button>
        </div>
      )}
    </li>
  )
}

function PlanRowPreview({ item, number }: { item: SavedItem; number?: number }) {
  const title = displayExperienceTitle(item)
  const imageUrl = item.screenshot_url || item.thumbnail_url
  return (
    <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-2.5 py-2 shadow-lg w-72 opacity-95">
      <span className="flex-shrink-0 w-6 h-6 rounded-full bg-night-900 text-white text-xs font-semibold flex items-center justify-center">
        {number ?? ''}
      </span>
      <div className="w-12 h-12 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={getProxiedImageUrl(imageUrl) || imageUrl} alt="" className="w-full h-full object-cover" />
        ) : null}
      </div>
      <p className="text-sm font-medium text-charcoal truncate">{title}</p>
    </div>
  )
}
