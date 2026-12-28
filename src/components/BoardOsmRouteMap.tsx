'use client'

import { useEffect, useRef, useState } from 'react'
import MapSkeleton from '@/components/MapSkeleton'
import { boardPlaceTitle } from '@/lib/board-place-labels'

type RouteStop = {
  id: string
  latitude: number | null
  longitude: number | null
  title?: string | null
  place_name?: string | null
  url?: string | null
  description?: string | null
}

declare global {
  interface Window {
    L?: any
  }
}

function loadLeaflet(): Promise<any> {
  if (window.L) return Promise.resolve(window.L)

  const existingCss = document.querySelector('link[data-fibi-leaflet]')
  if (!existingCss) {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
    link.setAttribute('data-fibi-leaflet', 'true')
    document.head.appendChild(link)
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-fibi-leaflet]')
    if (existing) {
      existing.addEventListener('load', () => resolve(window.L))
      existing.addEventListener('error', () => reject(new Error('Leaflet failed')))
      return
    }
    const script = document.createElement('script')
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
    script.async = true
    script.setAttribute('data-fibi-leaflet', 'true')
    script.onload = () => resolve(window.L)
    script.onerror = () => reject(new Error('Leaflet failed'))
    document.head.appendChild(script)
  })
}

export default function BoardOsmRouteMap({
  stops,
  focusStopId,
  isRoute = false,
}: {
  stops: RouteStop[]
  focusStopId?: string | null
  isRoute?: boolean
}) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<any>(null)
  const markersRef = useRef<Map<string, any>>(new Map())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const el = mapRef.current
    if (!el || stops.length === 0) return
    let cancelled = false
    let map: any = null
    const markers = markersRef.current
    setLoading(true)

    void loadLeaflet()
      .then((L) => {
        if (cancelled || !mapRef.current || !L) return
        map = L.map(mapRef.current, { scrollWheelZoom: false, zoomControl: true })
        mapInstanceRef.current = map
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap',
          maxZoom: 18,
        }).addTo(map)

        const points = stops
          .map((stop, index) => {
            const lat = Number(stop.latitude)
            const lng = Number(stop.longitude)
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
            return {
              id: stop.id,
              lat,
              lng,
              index: index + 1,
              title: stop.title || stop.place_name || stop.url ? boardPlaceTitle(stop) : `Stop ${index + 1}`,
            }
          })
          .filter(Boolean) as Array<{
          id: string
          lat: number
          lng: number
          index: number
          title: string
        }>

        const latLngs = points.map((point) => [point.lat, point.lng])
        markers.clear()
        const size = isRoute ? 24 : 16
        points.forEach((point) => {
          const marker = L.marker([point.lat, point.lng], {
            title: point.title,
            icon: L.divIcon({
              className: '',
              html: `<div style="width:${size}px;height:${size}px;border-radius:999px;background:#2E9EE8;color:#fff;font:600 12px/${size - 4}px sans-serif;text-align:center;border:2px solid #fff">${isRoute ? point.index : ''}</div>`,
              iconSize: [size, size],
              iconAnchor: [size / 2, size / 2],
            }),
          }).addTo(map)
          const popup = document.createElement('span')
          popup.textContent = point.title
          marker.bindPopup(popup)
          markers.set(point.id, marker)
        })

        if (latLngs.length > 1) {
          if (isRoute) {
            L.polyline(latLngs, { color: '#2E9EE8', weight: 4, opacity: 0.9 }).addTo(map)
          }
          map.fitBounds(latLngs, { padding: [28, 28] })
        } else if (latLngs.length === 1) {
          map.setView(latLngs[0], 13)
        }
        setLoading(false)
      })
      .catch(() => {
        // Keep the numbered route list if the fallback map cannot load.
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
      markers.clear()
      mapInstanceRef.current = null
      map?.remove()
    }
  }, [stops, isRoute])

  useEffect(() => {
    if (!focusStopId) return
    const map = mapInstanceRef.current
    const marker = markersRef.current.get(focusStopId)
    const stop = stops.find((item) => item.id === focusStopId)
    if (!map || !marker || !stop) return
    const lat = Number(stop.latitude)
    const lng = Number(stop.longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    map.setView([lat, lng], Math.max(map.getZoom?.() ?? 12, 13), { animate: true })
    marker.openPopup()
  }, [focusStopId, stops])

  return (
    <div className="relative">
      <div ref={mapRef} className="relative z-0 w-full h-64 sm:h-80 lg:h-72 bg-night-800" />
      {loading ? <MapSkeleton /> : null}
    </div>
  )
}
