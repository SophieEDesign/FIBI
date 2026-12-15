'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import {
  addGuestSave,
  clearGuestPendingBoard,
  mergeGuestSavesToAccount,
  removeGuestSave,
  setGuestPendingBoard,
  type GuestSave,
} from '@/lib/guest-saves'
import {
  SAMPLE_DAYS,
  SAMPLE_TRIP_NAME,
  getSamplePlace,
  orderedSamplePlaces,
  type SamplePlace,
} from '@/lib/sample-trip'
import { MAP_STYLE, useGoogleMaps } from '@/components/SharedItineraryView'
import SamplePhotoCredits from '@/components/SamplePhotoCredits'

type Gate =
  | { kind: 'place'; place: SamplePlace; guestIds: string[] }
  | { kind: 'trip'; guestIds: string[] }

const PLACES_AFTER_AUTH = '/app'
const TRIP_AFTER_AUTH = '/app/calendar'

function toGuestSave(place: SamplePlace): Omit<GuestSave, 'id' | 'created_at'> {
  return {
    url: place.url,
    // The saved link is a Maps link, so label it as the web rather than the original app.
    platform: 'Web',
    title: place.name,
    description: place.note,
    thumbnail_url: null,
    notes: null,
    location_country: place.country,
    location_city: place.city,
    place_name: place.name,
    place_id: null,
    latitude: place.latitude,
    longitude: place.longitude,
    formatted_address: place.location,
    category: place.category,
    location_status: 'resolved',
  }
}

export default function SampleTripView({ initialPlaceId }: { initialPlaceId: string | null }) {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const ordered = useMemo(() => orderedSamplePlaces(), [])
  const numberById = useMemo(() => new Map(ordered.map((p, i) => [p.id, i + 1])), [ordered])

  const initialPlace = getSamplePlace(initialPlaceId)
  const [activeDay, setActiveDay] = useState<1 | 2>(initialPlace?.day ?? 1)
  const [highlightId, setHighlightId] = useState<string | null>(initialPlace?.id ?? null)
  const [openId, setOpenId] = useState<string | null>(initialPlace?.id ?? null)
  const [gate, setGate] = useState<Gate | null>(null)
  const [signedIn, setSignedIn] = useState<{ id: string } | null>(null)
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())
  const [tripKept, setTripKept] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const mapsLoaded = useGoogleMaps()
  const [mapFailed, setMapFailed] = useState(false)
  const canMap = !!process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY && !mapFailed
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<any>(null)
  const markersRef = useRef<Map<string, any>>(new Map())
  const touchStartX = useRef<number | null>(null)

  const day = SAMPLE_DAYS.find((d) => d.day === activeDay) ?? SAMPLE_DAYS[0]
  const dayPlaces = day.placeIds
    .map((id) => ordered.find((p) => p.id === id))
    .filter((p): p is SamplePlace => Boolean(p))
  const openPlace = getSamplePlace(openId)
  const openIndex = openPlace ? ordered.findIndex((p) => p.id === openPlace.id) : -1
  const heroPlace = getSamplePlace(highlightId) ?? dayPlaces[0] ?? ordered[0]

  // Signed-in state. Anonymous sessions count as signed out.
  useEffect(() => {
    let cancelled = false
    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return
      const u = data.user
      setSignedIn(u && !isAnonymousUser(u) ? { id: u.id } : null)
    })
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user
      setSignedIn(u && !isAnonymousUser(u) ? { id: u.id } : null)
    })
    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [supabase])

  // Google calls this when the key is refused (for example on an unlisted domain).
  // Fall back to the place photo rather than showing Google's error panel.
  useEffect(() => {
    const w = window as unknown as { gm_authFailure?: () => void }
    const previous = w.gm_authFailure
    w.gm_authFailure = () => {
      mapInstanceRef.current = null
      markersRef.current.clear()
      setMapFailed(true)
      previous?.()
    }
    return () => {
      w.gm_authFailure = previous
    }
  }, [])

  // Create the map once
  useEffect(() => {
    if (!mapsLoaded || !canMap || !mapRef.current || mapInstanceRef.current) return
    mapInstanceRef.current = new window.google.maps.Map(mapRef.current, {
      zoom: 12,
      center: { lat: 38.7167, lng: -9.1395 },
      styles: MAP_STYLE,
      disableDefaultUI: true,
      zoomControl: true,
      gestureHandling: 'greedy',
      clickableIcons: false,
    })
  }, [mapsLoaded, canMap])

  // Numbered pins. The active day is framed and coloured, other days stay grey.
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || !window.google?.maps) return
    markersRef.current.forEach((m) => m.setMap(null))
    markersRef.current.clear()

    const bounds = new window.google.maps.LatLngBounds()
    let framed = 0
    ordered.forEach((place) => {
      const inDay = place.day === activeDay
      const active = highlightId === place.id
      const pos = { lat: place.latitude, lng: place.longitude }
      const marker = new window.google.maps.Marker({
        position: pos,
        map,
        title: place.name,
        label: {
          text: String(numberById.get(place.id)),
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
        setHighlightId(place.id)
        setOpenId(place.id)
      })
      markersRef.current.set(place.id, marker)
      if (inDay) {
        bounds.extend(pos)
        framed++
      }
    })
    if (framed === 1) {
      map.setCenter(bounds.getCenter())
      map.setZoom(14)
    } else if (framed > 1) {
      map.fitBounds(bounds, { top: 72, bottom: 48, left: 32, right: 32 })
    }
  }, [ordered, numberById, activeDay, highlightId, mapsLoaded])

  // Escape closes the open card, then the sign-in prompt
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (gate) cancelGate()
      else if (openId) setOpenId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gate, openId])

  const selectDay = (next: 1 | 2) => {
    setActiveDay(next)
    setHighlightId(null)
    setOpenId(null)
  }

  const openCard = (place: SamplePlace) => {
    setHighlightId(place.id)
    setOpenId(place.id)
    const map = mapInstanceRef.current
    if (map) map.panTo({ lat: place.latitude, lng: place.longitude })
  }

  const stepCard = (delta: number) => {
    const next = ordered[openIndex + delta]
    if (!next) return
    setActiveDay(next.day)
    openCard(next)
  }

  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartX.current
    touchStartX.current = null
    if (start == null) return
    const dx = e.changedTouches[0].clientX - start
    if (Math.abs(dx) < 50) return
    stepCard(dx < 0 ? 1 : -1)
  }

  const keepPlace = async (place: SamplePlace) => {
    setError(null)
    setMessage(null)
    const entry = addGuestSave(toGuestSave(place))
    if (!signedIn) {
      setGate({ kind: 'place', place, guestIds: [entry.id] })
      return
    }
    setBusy(true)
    const result = await mergeGuestSavesToAccount(signedIn.id, supabase)
    setBusy(false)
    if (result.error) {
      setError("That didn't work. Try again.")
      return
    }
    setSavedIds((prev) => new Set(prev).add(place.id))
    setMessage(`${place.name} is in your places.`)
  }

  const makeTripMine = async () => {
    setError(null)
    setMessage(null)
    // Add in reverse so the queue keeps itinerary order.
    const ids: string[] = []
    ;[...ordered].reverse().forEach((place) => {
      ids.unshift(addGuestSave(toGuestSave(place)).id)
    })
    setGuestPendingBoard({ name: SAMPLE_TRIP_NAME, saveIds: ids })

    if (!signedIn) {
      setGate({ kind: 'trip', guestIds: ids })
      return
    }
    setBusy(true)
    const result = await mergeGuestSavesToAccount(signedIn.id, supabase)
    setBusy(false)
    if (result.error) {
      setError("That didn't work. Try again.")
      return
    }
    setTripKept(true)
    router.push(
      result.itinerary_id
        ? `${TRIP_AFTER_AUTH}?itinerary_id=${encodeURIComponent(result.itinerary_id)}`
        : TRIP_AFTER_AUTH
    )
  }

  // "Not now" leaves nothing behind in the browser queue
  const cancelGate = () => {
    if (gate) {
      gate.guestIds.forEach(removeGuestSave)
      if (gate.kind === 'trip') clearGuestPendingBoard()
    }
    setGate(null)
  }

  const gateAfterAuth = gate?.kind === 'trip' ? TRIP_AFTER_AUTH : PLACES_AFTER_AUTH
  const signupHref = `/signup?redirect=${encodeURIComponent(gateAfterAuth)}`
  const loginHref = `/login?redirect=${encodeURIComponent(gateAfterAuth)}`

  const primaryBtn =
    'inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-full text-sm font-medium bg-sky-500 text-white hover:bg-sky-600 active:scale-[0.985] transition disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap'
  const secondaryBtn =
    'inline-flex items-center justify-center h-10 px-5 rounded-full text-sm font-medium border border-gray-300 text-gray-900 hover:bg-gray-50 transition disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap'

  return (
    <div className="min-h-screen bg-white md:flex md:h-screen md:overflow-hidden">
      {/* Map */}
      <div className="relative h-[46vh] min-h-[300px] md:h-auto md:flex-1 bg-gray-100">
        {canMap ? (
          <div ref={mapRef} className="absolute inset-0" />
        ) : heroPlace?.image ? (
          <img src={heroPlace.image} alt={heroPlace.name} className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 bg-brand-soft" />
        )}

        <div className="absolute top-4 left-4 right-4 flex items-center justify-between pt-[env(safe-area-inset-top)]">
          <Link
            href="/"
            className="inline-flex items-center gap-2 h-9 pl-2 pr-3.5 rounded-full bg-white/80 backdrop-blur-xl backdrop-saturate-150 shadow-soft text-sm font-medium text-gray-900"
          >
            <img src="/fibi-mark.png" alt="FIBI" className="h-[22px] w-auto" />
            Fibi
          </Link>
          {!signedIn && (
            <Link
              href="/login"
              className="inline-flex items-center h-9 px-4 rounded-full bg-white/80 backdrop-blur-xl backdrop-saturate-150 shadow-soft text-sm font-medium text-gray-900"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>

      {/* Sheet */}
      <section className="relative -mt-7 md:mt-0 md:w-[420px] md:shrink-0 md:overflow-y-auto bg-white rounded-t-sheet md:rounded-none shadow-soft-xl md:shadow-none md:border-l md:border-gray-200 px-5 pt-2.5 pb-12">
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-gray-300 md:hidden" aria-hidden />

        <div className="md:pt-6">
          <p className="text-xs font-medium uppercase tracking-[0.11em] text-gray-500">Sample trip</p>
          <h1 className="mt-1 text-[22px] leading-tight font-semibold text-gray-900">{SAMPLE_TRIP_NAME}</h1>
          <p className="mt-1 text-sm text-gray-600">
            {ordered.length} places · 2 days. Have a look around. No account needed.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" onClick={makeTripMine} disabled={busy || tripKept} className={primaryBtn}>
              {busy && !openId ? 'Saving…' : 'Make this trip mine'}
            </button>
            {!signedIn && (
              <span className="text-sm text-gray-600">
                Have an account?{' '}
                <Link href={`/login?redirect=${encodeURIComponent(TRIP_AFTER_AUTH)}`} className="font-medium text-sky-600 hover:text-sky-700">
                  Sign in
                </Link>
              </span>
            )}
          </div>
        </div>

        {message && (
          <p className="mt-3 text-sm text-green-700" role="status">
            {message}{' '}
            <Link href="/app" className="font-medium underline underline-offset-2">
              Open your places
            </Link>
          </p>
        )}
        {error && !openId && (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}

        {/* Day chips */}
        <div className="mt-6 flex gap-2" role="tablist" aria-label="Days">
          {SAMPLE_DAYS.map((d) => (
            <button
              key={d.day}
              type="button"
              role="tab"
              aria-selected={activeDay === d.day}
              onClick={() => selectDay(d.day)}
              className={`h-8 px-3.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                activeDay === d.day ? 'bg-night-900 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Day {d.day}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[15px] font-medium text-gray-900">{day.title}</p>

        {/* Stops: flick sideways on a phone */}
        <ol
          className="mt-3 -mx-5 px-5 flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-none pb-2 md:mx-0 md:px-0 md:grid md:overflow-visible"
          aria-label={`${day.title} stops`}
        >
          {dayPlaces.map((place) => {
            const isActive = highlightId === place.id
            return (
              <li key={place.id} className="snap-center shrink-0 w-[78%] sm:w-[60%] md:w-auto">
                <button
                  type="button"
                  onClick={() => openCard(place)}
                  className={`w-full text-left rounded-2xl border overflow-hidden transition-colors ${
                    isActive ? 'border-sky-300 bg-sky-50' : 'border-gray-200 bg-white hover:bg-gray-50'
                  }`}
                >
                  <span className="relative block aspect-[16/9] bg-brand-soft">
                    {place.image && (
                      <img src={place.image} alt={place.name} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                    )}
                    <span className="absolute left-2.5 top-2.5 w-6 h-6 rounded-full bg-sky-500 text-white text-xs font-semibold leading-6 text-center">
                      {numberById.get(place.id)}
                    </span>
                  </span>
                  <span className="block p-3.5">
                    <span className="block text-xs font-medium uppercase tracking-[0.08em] text-gray-500">{place.moment}</span>
                    <span className="block mt-0.5 text-[15px] font-medium text-gray-900">{place.name}</span>
                    <span className="block text-[13px] text-gray-600">{place.location}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>

        <div className="mt-10 text-[11px] leading-relaxed text-gray-500">
          <p className="mb-2">Sample places and notes are for illustration.</p>
          <SamplePhotoCredits className="[&_a]:text-gray-600" />
        </div>
      </section>

      {/* Place card */}
      {openPlace && (
        <div
          className="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-black/40"
          onClick={() => setOpenId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={openPlace.name}
            className="w-full md:max-w-md bg-white rounded-t-sheet md:rounded-3xl shadow-soft-xl overflow-hidden max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0].clientX
            }}
            onTouchEnd={onTouchEnd}
          >
            <div className="relative aspect-[4/3] bg-brand-soft">
              {openPlace.image && (
                <img src={openPlace.image} alt={openPlace.name} className="absolute inset-0 w-full h-full object-cover" />
              )}
              <button
                type="button"
                onClick={() => setOpenId(null)}
                aria-label="Close"
                className="absolute right-3 top-3 w-9 h-9 rounded-full bg-white/85 backdrop-blur text-gray-900 grid place-items-center shadow-soft"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
              <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-night-900/70 backdrop-blur text-xs font-medium text-white">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                {openPlace.source}
              </span>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
                Day {openPlace.day} · {openPlace.moment}
              </p>
              <h2 className="mt-1 text-xl font-semibold text-gray-900">{openPlace.name}</h2>
              <p className="mt-0.5 text-sm text-gray-600">{openPlace.location}</p>
              <p className="mt-3 text-[15px] text-gray-800">{openPlace.note}</p>

              {error && (
                <p className="mt-3 text-sm text-red-700" role="alert">
                  {error}
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => keepPlace(openPlace)}
                  disabled={busy || savedIds.has(openPlace.id)}
                  className={primaryBtn}
                >
                  {savedIds.has(openPlace.id) ? 'Saved' : busy ? 'Saving…' : 'Save this experience'}
                </button>
                <a
                  href={openPlace.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={secondaryBtn}
                >
                  Open in Maps
                </a>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-gray-100 pt-4">
                <button type="button" onClick={() => stepCard(-1)} disabled={openIndex <= 0} className={secondaryBtn}>
                  Previous
                </button>
                <span className="text-xs text-gray-500">
                  {openIndex + 1} of {ordered.length}
                </span>
                <button
                  type="button"
                  onClick={() => stepCard(1)}
                  disabled={openIndex >= ordered.length - 1}
                  className={secondaryBtn}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sign-in prompt */}
      {gate && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50"
          onClick={cancelGate}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sample-gate-title"
            className="w-full md:max-w-sm bg-white rounded-t-sheet md:rounded-3xl shadow-soft-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="sample-gate-title" className="text-xl font-semibold text-gray-900">
              {gate.kind === 'trip' ? 'Make this trip yours' : `Keep ${gate.place.name}`}
            </h2>
            <p className="mt-2 text-[15px] text-gray-600">
              {gate.kind === 'trip'
                ? `Create a free account and these ${ordered.length} places become your own trip. Change anything you like.`
                : 'Create a free account and it will be waiting in your places.'}
            </p>
            <div className="mt-6 grid gap-2">
              <Link href={signupHref} className={`${primaryBtn} h-11`}>
                Create free account
              </Link>
              <Link href={loginHref} className={`${secondaryBtn} h-11`}>
                Sign in
              </Link>
              <button
                type="button"
                onClick={cancelGate}
                className="h-10 text-sm font-medium text-gray-600 hover:text-gray-900"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
