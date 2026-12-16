'use client'

import { useEffect, useRef, useState, useMemo } from 'react'
import type { SavedItem } from '@/types/database'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import CalculateTripForMe from '@/components/CalculateTripForMe'
import ReportOrSuggestEditPanel from '@/components/ReportOrSuggestEditPanel'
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
}

interface TripBoardViewProps {
  slug: string
  board: BoardMeta
  items: BoardItem[]
}

export default function TripBoardView({ slug, board, items }: TripBoardViewProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const [isGoogleLoaded, setIsGoogleLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const router = useRouter()
  const supabase = createClient()

  const mapped = useMemo(
    () =>
      items.filter(
        (i) => i.latitude != null && i.longitude != null && !Number.isNaN(Number(i.latitude))
      ),
    [items]
  )

  const cityHint = useMemo(() => {
    const cities = [
      ...new Set(items.map((i) => i.location_city).filter(Boolean) as string[]),
    ]
    if (cities.length === 1) return cities[0]
    return null
  }, [items])

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUserId(user?.id ?? null)
    })
  }, [supabase])

  useEffect(() => {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
    if (!apiKey || mapped.length === 0) return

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
      return
    }
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}`
    script.async = true
    script.onload = () => setIsGoogleLoaded(true)
    document.head.appendChild(script)
  }, [mapped.length])

  useEffect(() => {
    if (!isGoogleLoaded || !mapRef.current || mapped.length === 0) return
    const g = window.google.maps as any
    const map = new g.Map(mapRef.current, {
      zoom: 12,
      center: { lat: Number(mapped[0].latitude), lng: Number(mapped[0].longitude) },
      disableDefaultUI: true,
      zoomControl: true,
      styles: [
        { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
      ],
    })
    const bounds = new g.LatLngBounds()
    mapped.forEach((item) => {
      const pos = { lat: Number(item.latitude), lng: Number(item.longitude) }
      new g.Marker({ position: pos, map, title: item.title || item.place_name || undefined })
      bounds.extend(pos)
    })
    if (mapped.length > 1) map.fitBounds(bounds, 40)
  }, [isGoogleLoaded, mapped])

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

          <p className="text-sm font-medium text-sky-300">Ready-made board</p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-semibold tracking-tight text-mist">
            {board.name}
          </h1>
          <p className="mt-2 text-sm text-mist-faint">
            {placeCount} place{placeCount === 1 ? '' : 's'}
            {cityHint ? ` in ${cityHint}` : ''}
            {' · '}
            By {board.author_name}
          </p>
          <p className="mt-4 text-base text-mist-muted leading-relaxed">{description}</p>
          <p className="mt-3 text-sm text-mist-faint leading-relaxed">
            This is a collection — a trip board you can adopt. Browse the places below, then keep
            them in your own plans.
          </p>
        </div>

        {mapped.length > 0 && (
          <div className="rounded-2xl overflow-hidden border border-night-700 bg-night-800">
            <div ref={mapRef} className="w-full h-56 sm:h-72" />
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
              {items.map((item) => {
                const title = item.title || item.place_name || getHostname(item.url)
                const loc =
                  item.place_name ||
                  [item.location_city, item.location_country].filter(Boolean).join(', ')
                return (
                  <li
                    key={item.id}
                    className="rounded-xl border border-night-700 bg-night-800/80 p-4 flex gap-3 items-center"
                  >
                    {item.screenshot_url || item.thumbnail_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.screenshot_url || item.thumbnail_url || ''}
                        alt=""
                        className="w-14 h-14 rounded-lg object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-lg bg-night-700 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-mist truncate">{title}</p>
                      {loc ? (
                        <p className="text-xs text-mist-faint truncate mt-0.5">{loc}</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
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
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <CalculateTripForMe places={items} source="public_board" />

        <div className="pt-1">
          <ReportOrSuggestEditPanel targetType="board" targetId={board.id} variant="dark" />
        </div>

        {error ? <p className="text-sm text-red-300 text-center">{error}</p> : null}

        <div className="rounded-2xl border border-night-700 bg-night-800/80 p-6 text-center space-y-3 sticky bottom-4">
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
              You&apos;ll create an account — it only takes a moment.
            </p>
          ) : null}
        </div>
      </main>
    </div>
  )
}
