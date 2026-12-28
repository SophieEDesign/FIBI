'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { SavedItem } from '@/types/database'
import { buildGoogleMapsRouteUrl } from '@/lib/google-maps-route'
import { displayExperienceTitle } from '@/lib/utils'
import { MAP_STYLE, useGoogleMaps } from '@/components/SharedItineraryView'

type GoogleMaps = Window['google']['maps']
type GoogleMapsMap = InstanceType<GoogleMaps['Map']>
type GoogleMapsMarker = InstanceType<GoogleMaps['Marker']>

function toLatLng(item: SavedItem): { lat: number; lng: number } | null {
  if (item.latitude == null || item.longitude == null) return null
  const lat = Number(item.latitude)
  const lng = Number(item.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { lat, lng }
}

function mappedStops(places: SavedItem[]) {
  return places.flatMap((item) => {
    const pos = toLatLng(item)
    return pos ? [{ item, pos }] : []
  })
}

export function TripRouteLink({ places }: { places: SavedItem[] }) {
  const route = useMemo(
    () =>
      buildGoogleMapsRouteUrl(
        mappedStops(places).map(({ pos }) => ({ latitude: pos.lat, longitude: pos.lng }))
      ),
    [places]
  )
  if (!route) return null

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1">
      <p className="text-xs text-secondary">
        {route.totalMapped} {route.totalMapped === 1 ? 'stop' : 'stops'} on the map
        {route.totalMapped > route.includedCount ? ` (first ${route.includedCount} stops)` : ''}
      </p>
      <a
        href={route.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm font-medium text-accent hover:underline"
      >
        Open route in Google Maps
      </a>
    </div>
  )
}

function BoardMapCanvas({ places }: { places: SavedItem[] }) {
  const mapsLoaded = useGoogleMaps()
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<GoogleMapsMap | null>(null)
  const markersRef = useRef<GoogleMapsMarker[]>([])

  useEffect(() => {
    if (!mapsLoaded || !mapRef.current || !window.google?.maps) return
    if (!mapInstanceRef.current) {
      mapInstanceRef.current = new window.google.maps.Map(mapRef.current, {
        zoom: 12,
        center: { lat: 20, lng: 0 },
        styles: MAP_STYLE,
        disableDefaultUI: true,
        zoomControl: true,
        gestureHandling: 'cooperative',
        clickableIcons: false,
      })
    }
    const map = mapInstanceRef.current
    markersRef.current.forEach((marker) => marker.setMap(null))

    const stops = mappedStops(places)
    const bounds = new window.google.maps.LatLngBounds()
    markersRef.current = stops.map(({ item, pos }, i) => {
      bounds.extend(pos)
      return new window.google.maps.Marker({
        position: pos,
        map,
        title: displayExperienceTitle(item),
        label: { text: String(i + 1), color: '#FFFFFF', fontSize: '12px', fontWeight: '600' },
        icon: {
          path: window.google.maps.SymbolPath?.CIRCLE ?? 0,
          scale: 12,
          fillColor: '#2E9EE8',
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2.5,
        },
      })
    })

    if (stops.length === 1) {
      map.setCenter(stops[0].pos)
      map.setZoom(15)
    } else if (stops.length > 1) {
      map.fitBounds(bounds, { top: 40, bottom: 32, left: 32, right: 32 })
    }
  }, [mapsLoaded, places])

  return (
    <div className="relative h-48 w-full overflow-hidden rounded-2xl border border-[color:var(--border-subtle)] bg-gray-100 sm:h-56">
      <div ref={mapRef} className="absolute inset-0" />
    </div>
  )
}

export default function TripBoardMap({ places }: { places: SavedItem[] }) {
  const [open, setOpen] = useState(false)
  const hasMappable = useMemo(() => places.some((item) => toLatLng(item)), [places])
  const canMap = hasMappable && !!process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY

  useEffect(() => {
    setOpen(window.matchMedia('(min-width: 768px)').matches)
  }, [])

  if (!hasMappable) return null

  return (
    <section className="mb-4 space-y-2" aria-label="Map of this board">
      {canMap && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="px-1 text-sm font-medium text-charcoal hover:underline"
        >
          {open ? 'Hide map' : 'Show map'}
        </button>
      )}
      {canMap && open && <BoardMapCanvas places={places} />}
      <TripRouteLink places={places} />
    </section>
  )
}
