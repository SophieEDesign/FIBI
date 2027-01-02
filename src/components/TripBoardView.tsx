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
import PublicBoardPlaceCard from '@/components/PublicBoardPlaceCard'
import { PlansIcon } from '@/components/CalendarView/icons'
import { detailCard, focusRing, primaryButton, secondaryButton } from '@/components/CalendarView/styles'
import { formatPlaceWhen, formatTripDates } from '@/lib/trip-board-meta'
import { boardCategoryLabel, boardPlaceTitle, isBoardEventCategory } from '@/lib/board-place-labels'
import { boardPlaceImageSrc, boardPlaceMapThumb } from '@/lib/board-place-image'
import { boardCover } from '@/lib/board-cover'
import { boardCreditLine } from '@/lib/board-credit'
import { hasFiniteCoords } from '@/lib/board-place-coords'
import { planBoardRoute } from '@/lib/board-route'
import MapSkeleton from '@/components/MapSkeleton'
import { buildGoogleMapsRouteUrl, GOOGLE_MAPS_STOP_LIMIT_NOTE, isGoogleMapsRouteCapped } from '@/lib/google-maps-route'
import { AnalyticsEvents, trackEvent } from '@/lib/analytics'
import { displayCaption, getHostname } from '@/lib/utils'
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
  return boardPlaceTitle(item) || getHostname(item.url)
}

function categoryLabel(category: string | null | undefined): string | undefined {
  return boardCategoryLabel(category)
}

function placeDates(item: BoardItem): string | undefined {
  return formatPlaceWhen(item.event_start_date, item.event_end_date, item.recurrence_note) || undefined
}

function placeLocationLine(item: BoardItem): string {
  const cityCountry = [item.location_city, item.location_country].filter(Boolean).join(', ')
  const placeName = item.place_name?.trim()
  if (placeName && placeName.toLowerCase() === placeTitle(item).toLowerCase()) {
    return cityCountry || item.formatted_address?.trim() || ''
  }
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
  const meta = [locationLine, categoryLabel(item.category)].filter(Boolean).join(' · ')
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
  const [mapReady, setMapReady] = useState(false)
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
  const mapThumbs = useMemo(() => new Map(items.map((item) => [item.id, boardPlaceMapThumb(item)])), [items])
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

  const route = useMemo(() => buildGoogleMapsRouteUrl(mapped), [mapped])

  const cityHint = useMemo(() => {
    const cities = [
      ...new Set(items.map((i) => i.location_city).filter(Boolean) as string[]),
    ]
    if (cities.length === 1) return cities[0]
    return null
  }, [items])

  const coverUrl =
    boardCover(
      board,
      items.filter((item) => !item.screenshot_url).map((item) => item.thumbnail_url)
    ) ||
    items.map((item) => item.screenshot_url || item.thumbnail_url).find(Boolean) ||
    ''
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
      const giveUp = window.setTimeout(() => {
        clearInterval(id)
        if (!ready()) setMapFailed(true)
      }, 10000)
      return () => {
        clearInterval(id)
        window.clearTimeout(giveUp)
      }
    }
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}`
    script.async = true
    script.onload = () => setIsGoogleLoaded(true)
    script.onerror = () => setMapFailed(true)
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
      const reveal = () => {
        loaded?.remove?.()
        idle?.remove?.()
        setMapReady(true)
      }
      const loaded = mapInstanceRef.current.addListener('tilesloaded', reveal)
      const idle = mapInstanceRef.current.addListener('idle', reveal)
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
  const placeLabel = `${placeCount} place${placeCount === 1 ? '' : 's'}`
  const dates = formatTripDates(board.start_date, board.end_date)
  const description =
    board.public_description?.trim() ||
    'A ready-made board of places worth keeping. Browse what is inside, then add it to your own plans.'
  const hasCost = items.length > 0

  const saveButton = (className = '') => (
    <button type="button" onClick={handleSaveBoard} disabled={saving} className={`${primaryButton} ${className}`}>
      <PlansIcon name="plus" />
      {saving ? 'Adding…' : 'Add to my plans'}
    </button>
  )

  return (
    <div data-theme="dark" className="bg-aurora text-[color:var(--text-primary)]">
      <div className="mx-auto w-full max-w-[1120px] px-4 pb-4 pt-4 sm:px-8 sm:pt-6">
        <nav className="mb-4 text-sm text-secondary" aria-label="Breadcrumb">
          <Link href="/collections" className={`rounded hover:text-[color:var(--text-primary)] ${focusRing}`}>
            Collections
          </Link>
          <span aria-hidden> / </span>
          <span className="text-[color:var(--text-primary)]">{board.name}</span>
        </nav>

        <section aria-labelledby="board-title" className="relative flex min-h-[360px] items-end rounded-3xl">
          <div className="absolute inset-0 overflow-hidden rounded-3xl bg-indigo-900" aria-hidden>
            {showCover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={coverUrl}
                alt=""
                className="h-full w-full object-cover object-[50%_35%]"
                onError={() => setCoverFailed(true)}
              />
            ) : (
              <div className="h-full w-full bg-[linear-gradient(135deg,var(--indigo-700)_0%,var(--sky-800)_55%,var(--orchid-700)_100%)]" />
            )}
            <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(10,10,28,0.95)_0%,rgba(10,10,28,0.78)_45%,rgba(10,10,28,0.05)_90%)] md:bg-[linear-gradient(to_top,rgba(10,10,28,0.94)_0%,rgba(10,10,28,0.74)_38%,rgba(10,10,28,0)_82%)]" />
          </div>

          <div className="relative flex w-full flex-wrap items-end justify-between gap-5 p-4 sm:p-7">
            <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2 text-white">
              <p className="text-sm font-medium text-sky-200">Ready-made board</p>
              <h1
                id="board-title"
                className="break-words text-balance text-[32px] font-semibold leading-[1.08] tracking-[-0.03em] text-white md:text-[44px]"
              >
                {board.name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-[18px] gap-y-1.5 text-sm text-white/90 sm:text-[15px]">
                {dates ? (
                  <span className="inline-flex items-center gap-2">
                    <PlansIcon name="calendar" />
                    {dates}
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-2">
                  <PlansIcon name="pin" />
                  {placeLabel}
                  {cityHint ? ` in ${cityHint}` : ''}
                </span>
                <span>{boardCreditLine(board)}</span>
              </div>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto md:ml-auto">
              {saveButton('flex-1 sm:flex-none')}
              <button
                type="button"
                onClick={() => void handleShareBoard()}
                aria-label="Share this board"
                className={secondaryButton}
              >
                <PlansIcon name="share" />
                {linkCopied ? 'Link copied' : 'Share'}
              </button>
            </div>
          </div>
        </section>

        {error ? (
          <p role="alert" className="mt-3 text-sm text-[color:var(--status-danger-fg)]">
            {error}
          </p>
        ) : null}

        <p className="my-5 max-w-2xl text-pretty text-base leading-relaxed text-secondary md:my-6">{description}</p>

        {board.claim_enabled ? (
          <div className="mb-6">
            <ClaimBoardPanel slug={slug} />
          </div>
        ) : null}

        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <aside aria-label="Board details" className="contents lg:col-start-2 lg:row-start-1 lg:flex lg:[@media(min-height:760px)]:sticky lg:top-20 lg:min-w-0 lg:flex-col lg:gap-3">
            {mapped.length > 0 && (
              <div ref={mapWrapRef} id="board-map" className={`${detailCard} order-first scroll-mt-32 lg:order-none lg:scroll-mt-20`}>
                {mapFailed ? (
                  <BoardOsmRouteMap stops={mapped} focusStopId={focusStopId} isRoute={isRoute} />
                ) : (
                  <div className="relative">
                    <div ref={mapRef} className="h-64 w-full bg-[color:var(--bg-inset)] sm:h-80 lg:h-72" />
                    {mapReady ? null : <MapSkeleton />}
                  </div>
                )}
                <div className="space-y-1 px-5 py-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="text-[15px] font-medium">{isRoute ? 'The route' : 'On the map'}</h2>
                    <p className="text-sm text-secondary">
                      {mapped.length} {isRoute ? 'stops' : mapped.length === 1 ? 'place' : 'places'}
                    </p>
                  </div>
                  {route ? (
                    <>
                      {isRoute ? (
                        <p className="text-sm text-secondary">
                          {dated
                            ? 'Stops follow the order of this board.'
                            : 'A suggested order, with nearby places together.'}
                        </p>
                      ) : null}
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
                        className={`inline-flex min-h-9 items-center rounded-lg text-sm font-medium text-[color:var(--text-link)] hover:text-[color:var(--text-link-hover)] ${focusRing}`}
                      >
                        {isRoute ? 'Open route in Google Maps' : 'Open in Google Maps'}
                      </a>
                      {isGoogleMapsRouteCapped(route) ? (
                        <p className="text-xs text-secondary">{GOOGLE_MAPS_STOP_LIMIT_NOTE}</p>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </div>
            )}

            <div className={`${detailCard} space-y-3 p-5`}>
              <div>
                <h2 className="text-[15px] font-medium">Make this board yours</h2>
                <p className="mt-1 text-sm text-secondary">Keep these places in your own plans.</p>
              </div>
              {saveButton('w-full')}
              {error ? <p className="text-sm text-[color:var(--status-danger-fg)]">{error}</p> : null}
              {!userId ? <p className="text-xs leading-relaxed text-secondary">Create an account, then come straight back to this board.</p> : null}
            </div>
          </aside>

          <section aria-labelledby="board-places" className="min-w-0 lg:col-start-1 lg:row-start-1">
            <h2 id="board-places" className="sr-only">
              Places in this board
            </h2>
            {items.length === 0 ? (
              <p className={`${detailCard} p-6 text-center text-sm text-secondary`}>No places on this board yet.</p>
            ) : slug === 'hampshire-adventures' ? (
              <div className="space-y-8">
                {(
                  [
                    ['Days out', plan.items.filter((item) => !isBoardEventCategory(item.category))],
                    ['Events', plan.items.filter((item) => isBoardEventCategory(item.category))],
                  ] as const
                ).map(([heading, group]) =>
                  group.length === 0 ? null : (
                    <div key={heading}>
                      <h2 className="mb-3 text-[15px] font-medium">{heading}</h2>
                      <ul className="grid grid-cols-2 content-start gap-3 sm:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] sm:gap-4">
                        {group.map((item) => (
                          <PublicBoardPlaceCard
                            key={item.id}
                            id={item.id}
                            title={placeTitle(item)}
                            location={placeLocationLine(item)}
                            dates={placeDates(item)}
                            blurb={displayCaption(item.description) || undefined}
                            category={categoryLabel(item.category)}
                            imageSrc={boardPlaceImageSrc(item)}
                            mapThumb={mapThumbs.get(item.id)}
                            url={item.url}
                            experienceSlug={item.experience_slug}
                            directionsUrl={directionsUrl(item)}
                            number={stopNumberById.get(item.id)}
                            onShowOnMap={isMappedPlace(item) ? () => focusStopOnMap(item) : undefined}
                          />
                        ))}
                      </ul>
                    </div>
                  )
                )}
              </div>
            ) : (
              <ul className="grid grid-cols-2 content-start gap-3 sm:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] sm:gap-4">
                {plan.items.map((item) => (
                  <PublicBoardPlaceCard
                    key={item.id}
                    id={item.id}
                    title={placeTitle(item)}
                    location={placeLocationLine(item)}
                    dates={placeDates(item)}
                    blurb={displayCaption(item.description) || undefined}
                    category={categoryLabel(item.category)}
                    imageSrc={boardPlaceImageSrc(item)}
                    mapThumb={mapThumbs.get(item.id)}
                    url={item.url}
                    experienceSlug={item.experience_slug}
                    directionsUrl={directionsUrl(item)}
                    number={stopNumberById.get(item.id)}
                    onShowOnMap={isMappedPlace(item) ? () => focusStopOnMap(item) : undefined}
                  />
                ))}
              </ul>
            )}

            {hasCost ? (
              <div className="mt-6">
                <CalculateTripForMe places={plan.items} source="public_board" />
              </div>
            ) : null}

            <BoardPhotoCredits
              urls={[coverUrl, ...items.filter((item) => !item.screenshot_url).map((item) => item.thumbnail_url)]}
              showsMaps={[...mapThumbs.values()].some(Boolean)}
            />
          </section>
        </div>

        <div className="mt-10 space-y-3">
          <ReportOrSuggestEditPanel targetType="board" targetId={board.id} variant="dark" />
          <MadeWithFibi source="shared_board" />
        </div>
      </div>
    </div>
  )
}
