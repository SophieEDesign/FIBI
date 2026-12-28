'use client'

import { useEffect, useRef, useState, useMemo } from 'react'
import type { SavedItem } from '@/types/database'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import CalculateTripForMe from '@/components/CalculateTripForMe'
import ReportOrSuggestEditPanel from '@/components/ReportOrSuggestEditPanel'
import ClaimBoardPanel from '@/components/ClaimBoardPanel'
import MadeWithFibi from '@/components/MadeWithFibi'
import BoardOsmRouteMap from '@/components/BoardOsmRouteMap'
import BoardPhotoCredits from '@/components/BoardPhotoCredits'
import { boardPlaceImageSrc } from '@/lib/board-place-image'
import { boardCreditLine } from '@/lib/board-credit'
import { hasFiniteCoords } from '@/lib/board-place-coords'
import { planBoardRoute } from '@/lib/board-route'
import { buildGoogleMapsRouteUrl } from '@/lib/google-maps-route'
import { AnalyticsEvents, trackEvent } from '@/lib/analytics'
import { getHostname } from '@/lib/utils'
import { isAnonymousUser } from '@/lib/anonymous-auth'

type BoardItem = SavedItem & { experience_slug?: string | null }

type BoardMeta = {
  id: string
  name: string
  public_description: string | null
  cover_image_url: string | null
  start_date: string | null
  end_date: string | null
  published_at: string
  public_slug: string
  author_name: string
  place_count: number
  public_credit_label?: string | null
  public_credit_handle?: string | null
  public_credit_approved?: boolean | null
  claim_enabled?: boolean | null
}

interface TripBoardViewProps {
  slug: string
  board: BoardMeta
  items: BoardItem[]
}

function isMappedPlace(item: { latitude: number | null; longitude: number | null }): boolean {
  return hasFiniteCoords(item)
}

function placeTitle(item: BoardItem): string {
  return item.title || item.place_name || getHostname(item.url)
}

function placeLocationLine(item: BoardItem): string {
  const cityCountry = [item.location_city, item.location_country].filter(Boolean).join(', ')
  const placeName = item.place_name?.trim()
  if (placeName) {
    return cityCountry ? `${placeName} · ${cityCountry}` : placeName
  }
  const address = item.formatted_address?.trim()
  if (address) return address
  return cityCountry
}

function directionsUrl(item: BoardItem): string | null {
  if (!isMappedPlace(item)) return null
  return `https://www.google.com/maps/dir/?api=1&destination=${Number(item.latitude)},${Number(item.longitude)}`
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function infoWindowHtml(item: BoardItem, locationLine: string): string {
  const title = escapeHtml(placeTitle(item))
  const meta = [locationLine, item.category?.trim()].filter(Boolean).join(' · ')
  const directions = directionsUrl(item)
  return [
    `<div style="max-width:220px;font-family:inherit;color:#171717">`,
    `<p style="margin:0;font-weight:600;font-size:13px;line-height:1.35">${title}</p>`,
    meta
      ? `<p style="margin:4px 0 0;font-size:12px;line-height:1.4;color:#525252">${escapeHtml(meta)}</p>`
      : '',
    `<p style="margin:8px 0 0;font-size:12px">`,
    `<a href="#board-item-${escapeHtml(item.id)}" style="color:#1B80C7;text-decoration:none">See in list</a>`,
    directions
      ? ` · <a href="${escapeHtml(directions)}" target="_blank" rel="noopener noreferrer" style="color:#1B80C7;text-decoration:none">Directions</a>`
      : '',
    `</p></div>`,
  ].join('')
}

export default function TripBoardView({ slug, board, items }: TripBoardViewProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapWrapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<any>(null)
  const markersRef = useRef<Map<string, any>>(new Map())
  const infoWindowRef = useRef<any>(null)
  const routeLineRef = useRef<any>(null)
  const directionsRendererRef = useRef<any>(null)
  const [isGoogleLoaded, setIsGoogleLoaded] = useState(false)
  const [mapFailed, setMapFailed] = useState(
    () => !process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  )
  const [focusStopId, setFocusStopId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [linkCopied, setLinkCopied] = useState(false)
  const [coverFailed, setCoverFailed] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  const dated = Boolean(board.start_date || board.end_date)
  const plan = useMemo(() => planBoardRoute(items, { dated }), [items, dated])
  const mapped = plan.stops
  const isRoute = plan.isRoute

  const stopNumberById = useMemo(() => {
    const numbers = new Map<string, number>()
    if (!isRoute) return numbers
    mapped.forEach((item, index) => {
      numbers.set(item.id, index + 1)
    })
    return numbers
  }, [mapped, isRoute])

  const route = useMemo(() => (isRoute ? buildGoogleMapsRouteUrl(mapped) : null), [mapped, isRoute])

  const cityHint = useMemo(() => {
    const cities = [
      ...new Set(items.map((i) => i.location_city).filter(Boolean) as string[]),
    ]
    if (cities.length === 1) return cities[0]
    return null
  }, [items])

  const coverUrl = board.cover_image_url?.trim() || ''
  const showCover = Boolean(coverUrl) && !coverFailed

  useEffect(() => {
    setCoverFailed(false)
  }, [coverUrl])

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUserId(user && !isAnonymousUser(user) ? user.id : null)
    })
  }, [supabase])

  useEffect(() => {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
    if (!apiKey || mapped.length === 0 || mapFailed) return

    const ready = () => !!(window.google?.maps?.Map && window.google?.maps?.Marker)
    if (ready()) {
      setIsGoogleLoaded(true)
      return
    }
    const existing = document.querySelector('script[src*="maps.googleapis.com"]')
    if (existing) {
      const id = setInterval(() => {
        if (ready()) {
          clearInterval(id)
          setIsGoogleLoaded(true)
        }
      }, 50)
      return () => clearInterval(id)
    }
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}`
    script.async = true
    script.onload = () => setIsGoogleLoaded(true)
    document.head.appendChild(script)
  }, [mapped.length, mapFailed])

  useEffect(() => {
    const w = window as unknown as { gm_authFailure?: () => void }
    const previous = w.gm_authFailure
    w.gm_authFailure = () => {
      setMapFailed(true)
      previous?.()
    }
    return () => {
      w.gm_authFailure = previous
    }
  }, [])

  useEffect(() => {
    if (mapFailed || mapped.length === 0 || !isGoogleLoaded) return
    const id = window.setTimeout(() => {
      if (!mapRef.current?.querySelector('.gm-style')) setMapFailed(true)
    }, 5000)
    return () => window.clearTimeout(id)
  }, [mapFailed, mapped.length, isGoogleLoaded])

  useEffect(() => {
    if (mapFailed || !isGoogleLoaded || !mapRef.current || mapped.length === 0) return

    if (!mapInstanceRef.current) {
      mapInstanceRef.current = new window.google.maps.Map(mapRef.current, {
        zoom: 12,
        center: { lat: Number(mapped[0].latitude), lng: Number(mapped[0].longitude) },
        disableDefaultUI: true,
        zoomControl: true,
        styles: [
          { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
        ],
      })
    }

    if (!infoWindowRef.current) {
      infoWindowRef.current = new window.google.maps.InfoWindow()
    }

    let cancelled = false
    const map = mapInstanceRef.current
    const markers = markersRef.current
    const infoWindow = infoWindowRef.current
    markers.forEach((marker) => marker.setMap(null))
    markers.clear()
    routeLineRef.current?.setMap(null)
    routeLineRef.current = null
    directionsRendererRef.current?.setMap(null)
    directionsRendererRef.current = null

    const bounds = new window.google.maps.LatLngBounds()
    mapped.forEach((item) => {
      const pos = { lat: Number(item.latitude), lng: Number(item.longitude) }
      const stopNumber = stopNumberById.get(item.id)
      const marker = new window.google.maps.Marker({
        position: pos,
        map,
        title: placeTitle(item),
        label: stopNumber
          ? { text: String(stopNumber), color: '#FFFFFF', fontSize: '12px', fontWeight: '600' }
          : undefined,
        icon: {
          path: window.google.maps.SymbolPath?.CIRCLE ?? 0,
          scale: stopNumber ? 12 : 8,
          fillColor: '#2E9EE8',
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2.5,
        },
      })
      marker.addListener('click', () => {
        if (!infoWindow) return
        infoWindow.setContent(infoWindowHtml(item, placeLocationLine(item)))
        infoWindow.open({ map, anchor: marker })
      })
      markers.set(item.id, marker)
      bounds.extend(pos)
    })

    const drawStraightRoute = () => {
      const path = mapped.map((item) => ({
        lat: Number(item.latitude),
        lng: Number(item.longitude),
      }))
      if (path.length < 2) return
      const Polyline = (window.google.maps as any).Polyline
      if (!Polyline) return
      routeLineRef.current = new Polyline({
        path,
        map,
        geodesic: true,
        strokeColor: '#2E9EE8',
        strokeOpacity: 0.9,
        strokeWeight: 4,
      })
    }

    if (mapped.length === 1) {
      map.setCenter(bounds.getCenter())
      map.setZoom(14)
    } else if (!isRoute) {
      map.fitBounds(bounds, 40)
    } else {
      map.fitBounds(bounds, 40)
      const routeStops = mapped
      const DirectionsService = (window.google.maps as any).DirectionsService
      const DirectionsRenderer = (window.google.maps as any).DirectionsRenderer
      if (DirectionsService && DirectionsRenderer && routeStops.length >= 2) {
        const renderer = new DirectionsRenderer({
          map,
          suppressMarkers: true,
          preserveViewport: true,
          polylineOptions: {
            strokeColor: '#2E9EE8',
            strokeOpacity: 0.9,
            strokeWeight: 4,
          },
        })
        directionsRendererRef.current = renderer
        const service = new DirectionsService()
        service.route(
          {
            origin: {
              lat: Number(routeStops[0].latitude),
              lng: Number(routeStops[0].longitude),
            },
            destination: {
              lat: Number(routeStops[routeStops.length - 1].latitude),
              lng: Number(routeStops[routeStops.length - 1].longitude),
            },
            waypoints: routeStops.slice(1, -1).map((item) => ({
              location: { lat: Number(item.latitude), lng: Number(item.longitude) },
              stopover: true,
            })),
            travelMode: (window.google.maps as any).TravelMode?.DRIVING || 'DRIVING',
          },
          (result: any, status: string) => {
            if (cancelled) return
            if (status === 'OK' && result) {
              renderer.setDirections(result)
              return
            }
            renderer.setMap(null)
            directionsRendererRef.current = null
            drawStraightRoute()
          }
        )
      } else {
        drawStraightRoute()
      }
    }

    return () => {
      cancelled = true
      markers.forEach((marker) => marker.setMap(null))
      markers.clear()
      routeLineRef.current?.setMap(null)
      routeLineRef.current = null
      directionsRendererRef.current?.setMap(null)
      directionsRendererRef.current = null
      infoWindow?.close()
    }
  }, [isGoogleLoaded, mapped, isRoute, stopNumberById, mapFailed])

  const focusStopOnMap = (item: BoardItem) => {
    mapWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setFocusStopId(item.id)
    if (mapFailed) return
    const map = mapInstanceRef.current
    const marker = markersRef.current.get(item.id)
    if (!map || !marker || !isMappedPlace(item)) return
    map.panTo({ lat: Number(item.latitude), lng: Number(item.longitude) })
    const zoom = map.getZoom?.() ?? 12
    if (zoom < 14) map.setZoom(14)
    const info = infoWindowRef.current
    if (!info) return
    info.setContent(infoWindowHtml(item, placeLocationLine(item)))
    info.open({ map, anchor: marker })
  }

  const handleShareBoard = async () => {
    const url = `${window.location.origin}/board/${slug}`
    try {
      if (navigator.share) {
        await navigator.share({ title: board.name, url })
        trackEvent(AnalyticsEvents.boardShare, { slug, method: 'native' })
        return
      }
      await navigator.clipboard.writeText(url)
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 2000)
      trackEvent(AnalyticsEvents.boardShare, { slug, method: 'clipboard' })
    } catch {
      // Share sheet dismissed
    }
  }

  const handleSaveBoard = async () => {
    setError(null)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || isAnonymousUser(user)) {
      router.push(`/signup?redirect=${encodeURIComponent(`/board/${slug}?save=1`)}`)
      return
    }
    setSaving(true)
    try {
      const res = await fetch(`/api/board/${slug}/save`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to save')
      router.push(`/app/calendar?itinerary_id=${encodeURIComponent(data.itinerary_id)}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setSaving(false)
    }
  }

  // Auto-save after signup redirect
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    if (params.get('save') === '1' && userId) {
      void handleSaveBoard()
      window.history.replaceState({}, '', `/board/${slug}`)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, slug])

  const placeCount = Number(board.place_count) || items.length
  const description =
    board.public_description?.trim() ||
    'A ready-made board of places worth keeping. Browse what is inside, then add it to your own plans.'

  return (
    <div className="bg-aurora">
      <main className="max-w-[720px] mx-auto w-full px-5 sm:px-8 pt-10 sm:pt-14 pb-16 space-y-8">
        <div>
          <nav className="text-xs text-mist-faint mb-4" aria-label="Breadcrumb">
            <Link href="/collections" className="hover:text-mist">
              Collections
            </Link>
            <span aria-hidden> / </span>
            <span className="text-mist">{board.name}</span>
          </nav>

          {showCover ? (
            <div className="mb-6 rounded-2xl overflow-hidden border border-night-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={coverUrl}
                alt=""
                className="h-52 sm:h-64 w-full object-cover"
                onError={() => setCoverFailed(true)}
              />
            </div>
          ) : null}

          <p className="text-sm font-medium text-sky-300">Ready-made board</p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-semibold tracking-tight text-mist">
            {board.name}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-sm text-mist-faint">
              {placeCount} place{placeCount === 1 ? '' : 's'}
              {cityHint ? ` in ${cityHint}` : ''}
              {' · '}
              {boardCreditLine(board)}
            </p>
            <button
              type="button"
              onClick={() => void handleShareBoard()}
              aria-label="Share this board"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-night-700 bg-night-800 text-sm font-medium text-mist hover:border-sky-400/50 hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13" />
              </svg>
              {linkCopied ? 'Link copied' : 'Share this board'}
            </button>
          </div>
          <p className="mt-4 text-base text-mist-muted leading-relaxed">{description}</p>
          <p className="mt-3 text-sm text-mist-faint leading-relaxed">
            This is a collection — a trip board you can adopt. Browse the places below, then keep
            them in your own plans.
          </p>
        </div>

        {mapped.length > 0 && (
          <div ref={mapWrapRef} id="board-map" className="scroll-mt-24 space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold text-mist">
                {isRoute ? 'The route' : 'On the map'}
              </h2>
              <p className="text-xs text-mist-faint">
                {mapped.length} {isRoute ? 'stops' : mapped.length === 1 ? 'place' : 'places'}
              </p>
            </div>
            {mapFailed ? (
              <div className="rounded-2xl overflow-hidden border border-night-700 bg-night-800">
                <BoardOsmRouteMap stops={mapped} focusStopId={focusStopId} isRoute={isRoute} />
              </div>
            ) : (
              <div className="rounded-2xl overflow-hidden border border-night-700 bg-night-800">
                <div ref={mapRef} className="w-full h-64 sm:h-80" />
              </div>
            )}
            {route ? (
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <p className="text-xs text-mist-faint">
                  {dated
                    ? 'Stops follow the order of this board.'
                    : 'A suggested order, with nearby places together.'}
                </p>
                <a
                  href={route.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackEvent(AnalyticsEvents.boardRouteOpen, {
                      slug,
                      stop_count: route.includedCount,
                    })
                  }
                  className="text-xs font-medium text-sky-300 hover:text-sky-200"
                >
                  Open route in Google Maps
                </a>
              </div>
            ) : null}
          </div>
        )}

        <section className="space-y-3" aria-labelledby="board-places">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="board-places" className="text-lg font-semibold text-mist">
              Places in this board
            </h2>
            <p className="text-xs text-mist-faint">
              {placeCount} {placeCount === 1 ? 'place' : 'places'}
            </p>
          </div>

          {items.length === 0 ? (
            <p className="text-sm text-mist-muted">No places on this board yet.</p>
          ) : (
            <ul className="space-y-2">
              {plan.items.map((item) => {
                const title = placeTitle(item)
                const loc = placeLocationLine(item)
                const imageSrc = boardPlaceImageSrc(item)
                const stopNumber = stopNumberById.get(item.id)
                const mappedPlace = isMappedPlace(item)
                const dirUrl = directionsUrl(item)
                const blurb = item.description?.trim()
                const category = item.category?.trim()
                return (
                  <li
                    key={item.id}
                    id={`board-item-${item.id}`}
                    className="scroll-mt-24 rounded-xl border border-night-700 bg-night-800/80 p-4 flex flex-col sm:flex-row gap-3 sm:items-start"
                  >
                    <div className="relative shrink-0 self-start">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageSrc}
                        alt=""
                        className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover shrink-0 bg-night-700"
                      />
                      {stopNumber ? (
                        <button
                          type="button"
                          onClick={() => focusStopOnMap(item)}
                          aria-label={`Show stop ${stopNumber} on the map`}
                          className="absolute -top-1.5 -left-1.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-sky-400 px-1.5 text-[11px] font-semibold text-night-950 hover:bg-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                        >
                          {stopNumber}
                        </button>
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-mist">{title}</p>
                        {category ? (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-night-700/80 text-mist-muted">
                            {category}
                          </span>
                        ) : null}
                      </div>
                      {loc ? (
                        <p className="text-xs text-mist-faint mt-0.5">{loc}</p>
                      ) : null}
                      {blurb ? (
                        <p className="text-xs sm:text-sm text-mist-muted line-clamp-2 mt-1.5 leading-relaxed">
                          {blurb}
                        </p>
                      ) : null}
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
                        {item.experience_slug ? (
                          <Link
                            href={`/discover/${item.experience_slug}`}
                            className="text-xs font-medium text-sky-300 hover:text-sky-200"
                          >
                            Cost & details
                          </Link>
                        ) : null}
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-sky-300 hover:text-sky-200"
                        >
                          Open
                        </a>
                        {mappedPlace && dirUrl ? (
                          <a
                            href={dirUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-sky-300 hover:text-sky-200"
                          >
                            Directions
                          </a>
                        ) : null}
                        {mappedPlace ? (
                          <button
                            type="button"
                            onClick={() => focusStopOnMap(item)}
                            className="text-xs text-sky-300 hover:text-sky-200"
                          >
                            Show on map
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          <BoardPhotoCredits
            urls={[coverUrl, ...items.filter((item) => !item.screenshot_url).map((item) => item.thumbnail_url)]}
          />
        </section>

        <CalculateTripForMe places={plan.items} source="public_board" />

        <div className="pt-1 space-y-3">
          <ReportOrSuggestEditPanel targetType="board" targetId={board.id} variant="dark" />
          {board.claim_enabled ? <ClaimBoardPanel slug={slug} /> : null}
        </div>

        {error ? <p className="text-sm text-red-300 text-center">{error}</p> : null}

        <div className="rounded-2xl border border-night-700 bg-night-800/95 p-4 sm:p-6 text-center space-y-3 shadow-soft-lg">
          <p className="text-sm text-mist-muted">Keep these places in your own plans.</p>
          <button
            type="button"
            onClick={handleSaveBoard}
            disabled={saving}
            className="w-full sm:w-auto inline-flex items-center justify-center h-12 px-8 rounded-full bg-sky-400 text-night-950 text-sm font-medium hover:bg-sky-300 disabled:opacity-50 transition-colors"
          >
            {saving ? 'Adding…' : 'Add this board to my plans'}
          </button>
          {!userId ? (
            <p className="text-xs text-mist-faint">
              Create an account, then come straight back to this board.
            </p>
          ) : null}
        </div>

        <MadeWithFibi source="shared_board" />
      </main>
    </div>
  )
}
