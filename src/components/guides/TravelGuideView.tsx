'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import SiteFooter from '@/components/SiteFooter'
import GuideMap from '@/components/guides/GuideMap'
import GuidePlaceCard from '@/components/guides/GuidePlaceCard'
import GuideCardLink from '@/components/guides/GuideCardLink'
import { Button } from '@/components/ui/Button'
import { createClient } from '@/lib/supabase/client'
import {
  addGuestSave,
  setGuestPendingBoard,
  type GuestSave,
} from '@/lib/guest-saves'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import {
  boardForGuide,
  defaultBoardNameFromGuide,
  formatGuideDate,
  groupPlacesBySection,
  guideDestinationKey,
  guidePlaceLinks,
  guidePlaceToSavedItemFields,
  saveAllLabel as saveAllText,
  sharedGuideSources,
  type GuideCard,
} from '@/lib/travel-guides-shared'
import { setGuideAttribution, signupHrefForGuide } from '@/lib/guide-attribution'
import type { TravelGuide, TravelGuidePlace } from '@/types/database'

interface TravelGuideViewProps {
  guide: TravelGuide
  places: TravelGuidePlace[]
  related: GuideCard[]
  destinationHubSlug: string | null
  /** Skip this view’s own header/footer when a shell already provides them. */
  embedded?: boolean
  /** Guides hub path for breadcrumbs and related cards. Default `/travel-guides`. */
  basePath?: string
}

export default function TravelGuideView({
  guide,
  places,
  related,
  destinationHubSlug,
  embedded = false,
  basePath = '/travel-guides',
}: TravelGuideViewProps) {
  const router = useRouter()
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [isAnon, setIsAnon] = useState(false)
  const [savingPlaceId, setSavingPlaceId] = useState<string | null>(null)
  const [savedPlaceIds, setSavedPlaceIds] = useState<Set<string>>(new Set())
  const [savingAll, setSavingAll] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [introExpanded, setIntroExpanded] = useState(false)

  const sections = useMemo(() => groupPlacesBySection(places), [places])
  const locationLabel = [guide.destination_name || guide.city, guide.country]
    .filter(Boolean)
    .join(', ')
  const updated = formatGuideDate(guide.updated_at || guide.published_at)
  const destKey = guideDestinationKey(guide)
  const previewImages = useMemo(
    () =>
      places
        .map((p) => p.image_url)
        .filter((url): url is string => Boolean(url))
        .slice(0, 8),
    [places]
  )
  const introLong = (guide.introduction?.length ?? 0) > 160
  const signupHref = signupHrefForGuide(guide.slug, `/travel-guides/${guide.slug}`)

  useEffect(() => {
    setGuideAttribution(guide.id)
  }, [guide.id])

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUserId(user?.id ?? null)
      setIsAnon(isAnonymousUser(user))
    })
  }, [])

  const resolveAuth = async () => {
    const supabase = createClient()
    // Prefer getUser() so the session refreshes if needed before we read the token
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const id = user?.id ?? null
    const anon = isAnonymousUser(user)
    setUserId(id)
    setIsAnon(anon)

    let accessToken: string | null = null
    if (user && !anon) {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      accessToken = session?.access_token ?? null
    }

    return { userId: id, isAnon: anon, accessToken }
  }

  const authHeaders = (accessToken: string | null): HeadersInit =>
    accessToken ? { Authorization: `Bearer ${accessToken}` } : {}

  const onSelectPlace = useCallback((id: string | null) => {
    setSelectedPlaceId(id)
    if (id && typeof document !== 'undefined') {
      document.getElementById(`place-${id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      })
    }
  }, [])

  const guestFieldsFromPlace = (place: TravelGuidePlace): Omit<GuestSave, 'id' | 'created_at'> => {
    const fields = guidePlaceToSavedItemFields(place)
    return {
      url: fields.url,
      platform: fields.platform,
      title: fields.title,
      description: fields.description,
      thumbnail_url: fields.thumbnail_url,
      notes: null,
      location_country: fields.location_country,
      location_city: fields.location_city,
      place_name: fields.place_name,
      place_id: fields.place_id,
      latitude: fields.latitude,
      longitude: fields.longitude,
      formatted_address: fields.formatted_address,
      category: fields.category,
    }
  }

  const handleSavePlace = async (place: TravelGuidePlace) => {
    setError(null)
    setMessage(null)
    setSavingPlaceId(place.id)

    try {
      const auth = await resolveAuth()
      if (!auth.userId || auth.isAnon) {
        addGuestSave(guestFieldsFromPlace(place))
        setSavedPlaceIds((prev) => new Set(prev).add(place.id))
        setMessage('Saved for now. Create a free account to keep your places.')
        return
      }

      const res = await fetch(`/api/travel-guides/places/${place.id}/save`, {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(auth.accessToken),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "That didn't work. Try again.")
      setSavedPlaceIds((prev) => new Set(prev).add(place.id))
      setMessage(data.duplicate ? 'Already in your places.' : 'Saved to your places.')
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setSavingPlaceId(null)
    }
  }

  const handleSaveAll = async () => {
    setError(null)
    setMessage(null)
    setSavingAll(true)

    try {
      const auth = await resolveAuth()
      if (!auth.userId || auth.isAnon) {
        const saveIds: string[] = []
        for (const place of places) {
          const entry = addGuestSave(guestFieldsFromPlace(place))
          saveIds.push(entry.id)
          setSavedPlaceIds((prev) => new Set(prev).add(place.id))
        }
        setGuestPendingBoard({
          name: defaultBoardNameFromGuide(guide),
          cover_image_url: guide.cover_image_url,
          saveIds,
        })
        setMessage('Places saved for now. Create a free account to keep them on a Travel Board.')
        return
      }

      const res = await fetch(`/api/travel-guides/${guide.slug}/save`, {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(auth.accessToken),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "That didn't work. Try again.")
      if (!data.itinerary_id) {
        throw new Error("That didn't work. Try again.")
      }
      setMessage(`Saved to ${data.name || 'your Travel Board'}. Opening Trips…`)
      router.push(`/app/calendar?itinerary_id=${encodeURIComponent(data.itinerary_id)}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setSavingAll(false)
    }
  }

  const saveAllLabel = savingAll ? 'Saving…' : saveAllText(places.length)
  const pairedBoard = boardForGuide(guide.slug)
  const sources = useMemo(() => sharedGuideSources(places), [places])
  const sharedUrls = new Set(sources.map((s) => s.url))

  const guidesHome = basePath
  const inAppShell = basePath.startsWith('/app')
  const Wrapper = inAppShell ? 'main' : 'div'

  let placeIndex = 0

  const saveAllButton = (fullWidth = false) => (
    <Button
      type="button"
      variant="guide"
      size="lg"
      fullWidth={fullWidth}
      onClick={handleSaveAll}
      disabled={savingAll}
    >
      {saveAllLabel}
    </Button>
  )

  return (
    <div
      className={`guide-theme bg-guide-page flex flex-col ${
        inAppShell ? 'pb-20 md:pb-0' : embedded ? '' : 'min-h-screen'
      }`}
    >
      {!embedded && (
      <header className="fixed inset-x-0 top-0 z-30 border-b border-guide-line bg-guide-page/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link
            href={userId && !isAnon ? '/app' : '/'}
            className="text-lg font-semibold tracking-[-0.02em] text-guide-text"
          >
            FIBI
          </Link>
          <nav className="flex items-center gap-3 text-sm">
            {userId && !isAnon && (
              <Link
                href="/app"
                className="hidden text-guide-muted transition-colors hover:text-guide-text sm:inline"
              >
                Your experiences
              </Link>
            )}
            <Link
              href={guidesHome}
              className="hidden text-guide-muted transition-colors hover:text-guide-text sm:inline"
            >
              Explore guides
            </Link>
            <Button href="/add" variant="guide" size="sm">
              Save an experience
            </Button>
          </nav>
        </div>
      </header>
      )}

      <Wrapper className="flex-1">
        <section data-theme="dark" className="guide-theme relative overflow-hidden">
          <div className="absolute inset-0 overflow-hidden bg-night-950">
            {guide.cover_image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={guide.cover_image_url}
                alt={guide.title}
                fetchPriority="high"
                className="h-full w-full object-cover scale-[1.02]"
              />
            ) : (
              <div className="h-full w-full bg-brand-night" />
            )}
            <div
              className="absolute inset-0 bg-gradient-to-t from-night-950 via-night-950/20 to-night-950/5"
              aria-hidden
            />
          </div>

          <div className={`relative z-10 flex min-h-[72vh] flex-col justify-end px-5 pb-10 sm:min-h-[80vh] sm:px-8 sm:pb-16 ${embedded ? 'pt-36 sm:pt-44' : 'pt-48'}`}>
            <div className="relative isolate mx-auto w-full max-w-[1056px]">
              {/* Extends the scrim behind the text, however tall the content is. */}
              <div
                className="pointer-events-none absolute -inset-x-[100vw] -top-28 -bottom-10 -z-10 bg-[linear-gradient(to_bottom,rgba(10,10,28,0)_0,rgba(10,10,28,0.64)_7rem,rgba(10,10,28,0.7)_100%)] sm:-bottom-16 md:right-auto md:w-[calc(100vw+58rem)] md:[mask-image:linear-gradient(to_right,#000_calc(100%_-_14rem),transparent)]"
                aria-hidden
              />
              <nav className="mb-5 text-sm text-mist" aria-label="Breadcrumb">
                <ol className="flex flex-wrap items-center gap-1.5">
                  <li>
                    <Link href={guidesHome} className="underline underline-offset-4 hover:text-sky-300">
                      Explore guides
                    </Link>
                  </li>
                  {destinationHubSlug && destKey && (
                    <>
                      <li aria-hidden className="text-mist">
                        /
                      </li>
                      <li>
                        <Link
                          href={`/travel-guides/in/${destinationHubSlug}`}
                          className="underline underline-offset-4 hover:text-sky-300"
                        >
                          {destKey}
                        </Link>
                      </li>
                    </>
                  )}
                  <li aria-hidden className="text-mist">
                    /
                  </li>
                  <li aria-current="page" className="text-mist">
                    {guide.title}
                  </li>
                </ol>
              </nav>

              <div className="mb-5 flex flex-wrap gap-2">
                {locationLabel && (
                  <span className="rounded-full border border-sky-300/40 bg-night-950/80 px-3 py-1 text-xs font-medium uppercase tracking-[0.1em] text-sky-300">
                    {locationLabel}
                  </span>
                )}
                <span className="rounded-full border border-night-600 bg-night-950/80 px-3 py-1 text-xs font-medium text-mist">
                  {places.length} place{places.length === 1 ? '' : 's'}
                </span>
                {updated && (
                  <span className="rounded-full border border-night-600 bg-night-950/80 px-3 py-1 text-xs text-mist">
                    Updated {updated}
                  </span>
                )}
              </div>

              <h1 className="max-w-3xl text-4xl font-semibold leading-[1.05] tracking-[-0.032em] text-mist sm:text-5xl md:text-6xl text-balance">
                {guide.title}
              </h1>

              {guide.introduction && (
                <div className="mt-5 max-w-xl">
                  <p
                    className={`text-base leading-relaxed text-mist sm:text-lg ${
                      !introExpanded && introLong ? 'line-clamp-2' : ''
                    }`}
                  >
                    {guide.introduction}
                  </p>
                  {introLong && (
                    <button
                      type="button"
                      aria-expanded={introExpanded}
                      onClick={() => setIntroExpanded((v) => !v)}
                      className="mt-1 py-1 text-sm font-medium text-mist underline underline-offset-4"
                    >
                      {introExpanded ? 'Show less' : 'Read more'}
                    </button>
                  )}
                </div>
              )}

              {places.length > 0 && (
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  {saveAllButton()}
                  {(!userId || isAnon) && (
                    <Button
                      href={signupHref}
                      variant="guide-secondary"
                      size="lg"
                      className="bg-night-950/70"
                    >
                      Create a free account
                    </Button>
                  )}
                </div>
              )}

              {pairedBoard && (
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-mist">
                  These places also sit on a {pairedBoard.name} board, with a few more corners worth keeping.{' '}
                  <Link href={`/board/${pairedBoard.slug}`} className="font-medium underline underline-offset-4 hover:text-sky-300">
                    Open the {pairedBoard.name} board
                  </Link>
                </p>
              )}

              {(message || error) && (
                <p
                  className={`mt-4 max-w-xl text-sm ${error ? 'text-guide-danger' : 'text-mist'}`}
                  role="status"
                >
                  {error || message}
                  {message && (!userId || isAnon) && (
                    <>
                      {' '}
                      <Link
                        href={signupHref}
                        className="underline underline-offset-2"
                      >
                        Create a free FIBI account
                      </Link>
                    </>
                  )}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Visual strip of place photos */}
        {previewImages.length >= 3 && (
          <section className="mx-auto w-full max-w-[1120px] px-5 pt-2 sm:px-8" aria-hidden>
            <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-3">
              {previewImages.map((url, i) => (
                <div
                  key={`${url}-${i}`}
                  className="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl border border-guide-line bg-guide-raised sm:h-24 sm:w-36"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Map */}
        {places.some((p) => p.latitude != null && p.longitude != null) && (
          <section className="mx-auto max-w-[1120px] px-5 pt-12 sm:px-8 sm:pt-16">
            <div className="mb-4 flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-guide-accent">
                  Explore
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-guide-text sm:text-3xl">
                  On the map
                </h2>
              </div>
              <p className="hidden text-sm text-guide-muted sm:block">
                Tap a pin, then save what you love.
              </p>
            </div>
            <GuideMap
              places={places}
              selectedPlaceId={selectedPlaceId}
              onSelectPlace={onSelectPlace}
              className="overflow-hidden rounded-2xl border border-guide-line"
            />
          </section>
        )}

        <section className="mx-auto max-w-[1120px] px-5 py-14 sm:px-8 sm:py-20">
          {sections.map(({ section, places: sectionPlaces }) => {
            const small = sectionPlaces.length <= 2
            return (
              <div key={section} className="mb-16 last:mb-0">
                <div className="mb-6 flex items-end gap-4 sm:mb-8">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium uppercase tracking-[0.12em] text-guide-accent">
                      {sectionPlaces.length} stop{sectionPlaces.length === 1 ? '' : 's'}
                    </p>
                    <h2 className="mt-1 text-3xl font-semibold tracking-[-0.028em] text-guide-text sm:text-4xl">
                      {section}
                    </h2>
                  </div>
                  <div className="hidden h-px flex-1 bg-gradient-to-r from-guide-line-strong to-transparent sm:block" />
                </div>

                <div className={`grid gap-5 sm:gap-6 ${small ? '' : 'sm:grid-cols-2'}`}>
                  {sectionPlaces.map((place, i) => {
                    placeIndex += 1
                    // Lead with a wide card when the remaining places pair up evenly.
                    const lead = !small && i === 0 && sectionPlaces.length % 2 === 1
                    const { referenceUrl } = guidePlaceLinks(place)
                    return (
                      <GuidePlaceCard
                        key={place.id}
                        place={place}
                        index={placeIndex}
                        wide={small || lead}
                        span={lead}
                        hideReference={Boolean(referenceUrl && sharedUrls.has(referenceUrl))}
                        selected={selectedPlaceId === place.id}
                        saving={savingPlaceId === place.id}
                        saved={savedPlaceIds.has(place.id)}
                        onSave={() => handleSavePlace(place)}
                        onShowOnMap={() => {
                          setSelectedPlaceId(place.id)
                          const mapEl = document.querySelector('[data-guide-map]')
                          if (mapEl) {
                            mapEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
                          } else {
                            window.scrollTo({ top: 0, behavior: 'smooth' })
                          }
                        }}
                      />
                    )
                  })}
                </div>
              </div>
            )
          })}

          {places.length === 0 && (
            <p className="py-16 text-center text-guide-muted">
              Places for this guide are coming soon.
            </p>
          )}

          {sources.length > 0 && (
            <p className="mt-10 text-sm text-guide-muted">
              {sources.length === 1 ? 'Source: ' : 'Sources: '}
              {sources.map((source, i) => (
                <span key={source.url}>
                  {i > 0 && ', '}
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-guide-accent underline underline-offset-4"
                  >
                    {source.label}
                  </a>
                </span>
              ))}
            </p>
          )}

          {places.length > 0 && (
            <div className="relative mt-12 overflow-hidden rounded-3xl border border-guide-line bg-guide-card bg-aurora px-6 py-12 text-center sm:px-10 sm:py-16">
              <div className="mx-auto max-w-lg">
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-guide-accent">
                  Keep them close
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-[-0.028em] text-guide-text sm:text-4xl text-balance">
                  {guide.destination_name
                    ? `Save the ${guide.destination_name} places you want to visit`
                    : 'Save the places you want to visit'}
                </h2>
                <p className="mt-4 leading-relaxed text-guide-muted">
                  You don&apos;t need to build an itinerary yet. Put them on a{' '}
                  {guide.destination_name || 'Travel'} Board, then come back when you&apos;re ready
                  to plan.
                </p>
                <div className="mt-8 flex flex-wrap justify-center gap-3">{saveAllButton()}</div>
                {!inAppShell && (
                  <p className="mt-5 text-sm text-guide-muted">Less scrolling. More living.</p>
                )}
              </div>
            </div>
          )}
        </section>

        <section className="border-t border-guide-line bg-guide-band py-14 sm:py-20">
          <div className="mx-auto max-w-[1120px] px-5 sm:px-8">
            {related.length > 0 ? (
              <>
                <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.12em] text-guide-accent">
                      Keep exploring
                    </p>
                    <h2 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-guide-text sm:text-3xl">
                      More guides{destKey ? ` in ${destKey}` : ''}
                    </h2>
                  </div>
                  {destinationHubSlug && (
                    <Link
                      href={`/travel-guides/in/${destinationHubSlug}`}
                      className="text-sm font-medium text-guide-accent underline-offset-4 hover:underline"
                    >
                      All guides for {destKey}
                    </Link>
                  )}
                </div>
                <div
                  className={`grid gap-5 sm:gap-6 ${
                    related.length > 1 ? 'sm:grid-cols-2' : ''
                  } ${related.length > 2 ? 'lg:grid-cols-3' : ''}`}
                >
                  {related.map((g) => (
                    <GuideCardLink
                      key={g.id}
                      guide={g}
                      basePath={guidesHome}
                      variant={related.length === 1 ? 'wide' : 'default'}
                    />
                  ))}
                </div>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-semibold tracking-[-0.02em] text-guide-text sm:text-3xl">
                  Keep exploring
                </h2>
                <p className="mt-2 text-guide-muted">A few more places to look while you&apos;re here.</p>
                <ul className="mt-8 grid gap-4 sm:grid-cols-3">
                  {[
                    { href: guidesHome, title: 'All guides', body: 'Another destination, another short read.' },
                    { href: '/collections', title: 'Collections', body: 'Ready-made boards of places to save.' },
                    { href: '/discover', title: 'Discover', body: 'Days out and experiences worth knowing.' },
                  ].map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="flex h-full flex-col rounded-2xl border border-guide-line bg-guide-card p-5 transition-colors hover:border-sky-400/60"
                      >
                        <span className="text-lg font-semibold text-guide-text">
                          {item.title} <span aria-hidden className="text-guide-accent">→</span>
                        </span>
                        <span className="mt-1 text-sm text-guide-muted">{item.body}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>
      </Wrapper>

      {/* Status toast — visible while scrolled past the hero */}
      {(message || error) && (
        <div
          className={`fixed inset-x-4 z-40 mx-auto flex max-w-lg items-start gap-3 rounded-2xl border bg-guide-raised px-4 py-3 text-sm shadow-soft-md sm:inset-x-auto sm:right-6 ${
            inAppShell ? 'bottom-36 sm:bottom-6' : 'bottom-24 sm:bottom-6'
          } ${
            error
              ? 'border-guide-danger text-guide-danger'
              : 'border-guide-line-strong text-guide-text'
          }`}
          role="status"
        >
          <p className="flex-1 py-1">
            {error || message}
            {message && (!userId || isAnon) && (
              <Link
                href={signupHref}
                className="mt-1 block w-fit font-medium text-guide-accent underline underline-offset-2"
              >
                Create a free account
              </Link>
            )}
          </p>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => {
              setMessage(null)
              setError(null)
            }}
            className="h-7 w-7 shrink-0 rounded-full text-guide-muted hover:text-guide-text"
          >
            ×
          </button>
        </div>
      )}

      {/* Mobile sticky save bar — sit above bottom nav when embedded in the app */}
      {places.length > 0 && (
        <div
          className={`fixed inset-x-0 z-30 border-t border-guide-line bg-guide-band/95 p-3 backdrop-blur-md sm:hidden ${
            inAppShell
              ? 'bottom-16 pb-3'
              : 'bottom-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]'
          }`}
        >
          {saveAllButton(true)}
        </div>
      )}

      {!embedded && (
        <div className={places.length > 0 ? 'pb-20 sm:pb-0' : undefined}>
          <SiteFooter />
        </div>
      )}
      {embedded && places.length > 0 && <div className="h-16 sm:hidden" aria-hidden />}
    </div>
  )
}
