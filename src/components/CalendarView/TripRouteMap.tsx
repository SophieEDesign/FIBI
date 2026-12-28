'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { SavedItem } from '@/types/database'
import { buildGoogleMapsRouteUrl } from '@/lib/google-maps-route'
import { displayExperienceTitle } from '@/lib/utils'
import { MAP_STYLE, useGoogleMaps } from '@/components/SharedItineraryView'
import { detailCard, focusRing } from './styles'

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
  // Keep board numbers so map pins match the numbered place cards.
  return places.flatMap((item, index) => {
    const pos = toLatLng(item)
    return pos ? [{ item, pos, number: index + 1 }] : []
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
    markersRef.current = stops.map(({ item, pos, number }) => {
      bounds.extend(pos)
      return new window.google.maps.Marker({
        position: pos,
        map,
        title: displayExperienceTitle(item),
        label: { text: String(number), color: '#FFFFFF', fontSize: '12px', fontWeight: '600' },
        icon: {
          path: window.google.maps.SymbolPath?.CIRCLE ?? 0,
          scale: 12,
          fillColor: '#1B80C7',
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
    <div className="relative h-56 w-full overflow-hidden bg-[color:var(--bg-inset)]">
      <div ref={mapRef} className="absolute inset-0" />
    </div>
  )
}

export default function TripBoardMap({ places }: { places: SavedItem[] }) {
  const [open, setOpen] = useState(false)
  const stops = useMemo(() => mappedStops(places), [places])
  const route = useMemo(
    () => buildGoogleMapsRouteUrl(stops.map(({ pos }) => ({ latitude: pos.lat, longitude: pos.lng }))),
    [stops]
  )
  const hasMappable = stops.length > 0
  const canMap = hasMappable && !!process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY

  useEffect(() => {
    setOpen(window.matchMedia('(min-width: 768px)').matches)
  }, [])

  if (!hasMappable) return null

  return (
    <section className={detailCard} aria-label="Map of this board">
      {canMap && open && <BoardMapCanvas places={places} />}
      <div className="px-5 py-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          {route && (
            <a
              href={route.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-11 items-center rounded-lg text-sm font-medium text-[color:var(--text-link)] hover:text-[color:var(--text-link-hover)] ${focusRing}`}
            >
              Open route in Google Maps
            </a>
          )}
          {canMap && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className={`min-h-11 rounded-lg text-sm text-secondary hover:text-[color:var(--text-primary)] ${focusRing}`}
            >
              {open ? 'Hide map' : 'Show map'}
            </button>
          )}
        </div>
        {route && route.totalMapped > route.includedCount && (
          <p className="-mt-1 pb-2 text-xs text-secondary">
            The route includes the first {route.includedCount} of {route.totalMapped} stops.
          </p>
        )}
      </div>
    </section>
  )
}
