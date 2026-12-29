'use client'

import { Suspense, useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { useAuth } from '@/lib/useAuth'
import { getProxiedImageUrl } from '@/lib/image-proxy'
import {
  cleanOGTitle,
  detectPlatform,
  extractGoogleMapsPlace,
  getHostname,
  isGenericOgTitle,
} from '@/lib/utils'
import { isTikTokUrl } from '@/lib/tiktok-url'
import {
  classifyPastedSuggestUrl,
  isSourceOnlyUrl,
  submissionStatusLabel,
} from '@/lib/experiences/submissions'
import type { PublicMatchCandidate } from '@/lib/experiences/submissions'
import type {
  ExperienceScheduleType,
  ExperienceType,
} from '@/types/database'

const CATEGORIES = [
  { value: 'day_out', label: 'Day out' },
  { value: 'attraction', label: 'Attraction' },
  { value: 'activity', label: 'Activity & nature' },
  { value: 'restaurant', label: 'Food & drink' },
  { value: 'event', label: 'Event' },
  { value: 'festival', label: 'Festival' },
  { value: 'concert', label: 'Concert or show' },
  { value: 'sport', label: 'Sport' },
  { value: 'weekend_break', label: 'Weekend break' },
  { value: 'holiday', label: 'Holiday' },
]

const EXPERIENCE_TYPES: Array<{ value: ExperienceType; label: string }> = [
  { value: 'place', label: 'Place or attraction' },
  { value: 'venue', label: 'Venue' },
  { value: 'event', label: 'Dated event' },
  { value: 'series', label: 'Recurring series or festival' },
  { value: 'stay', label: 'Place to stay' },
  { value: 'activity', label: 'Activity' },
  { value: 'destination', label: 'Destination' },
]

const WHY_PROMPTS = [
  'Great for a rainy day',
  'Lovely walk',
  'Brilliant food',
  'Good with kids',
  'Free to visit',
  'Quiet and peaceful',
]

const CATEGORY_FROM_ENRICH: Record<string, string> = {
  day_out: 'day_out',
  attraction: 'attraction',
  activity: 'activity',
  restaurant: 'restaurant',
  event: 'event',
  festival: 'festival',
  concert: 'concert',
  sport: 'sport',
  weekend_break: 'weekend_break',
  holiday: 'holiday',
  Food: 'restaurant',
  Stay: 'weekend_break',
  Nature: 'activity',
  Activity: 'activity',
  City: 'day_out',
  Beach: 'activity',
}

const FIELD =
  'w-full min-h-11 rounded-xl border border-night-600 bg-night-900 px-3.5 py-2.5 text-base text-mist placeholder:text-mist-faint focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-400'

const CHIP =
  'inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-night-800'

type PublicSubmission = {
  id?: string
  name: string
  status?: string
  city?: string | null
  published_experience_id?: string | null
  published_slug?: string | null
}

function mapEnrichCategory(value: string | null | undefined): string | null {
  if (!value) return null
  return CATEGORY_FROM_ENRICH[value] ?? null
}

function withHttp(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

function isUnusableLookupTitle(title: string | null | undefined): boolean {
  if (!title || isGenericOgTitle(title) || /^place from\s+/i.test(title)) return true
  return /radware|captcha|access denied|just a moment|attention required|bot check|cloudflare|enable javascript|security check/i.test(
    title
  )
}

function SuggestExperienceFormInner() {
  const searchParams = useSearchParams()
  const { user, loading: authLoading } = useAuth()
  const signedIn = !authLoading && !!user && !isAnonymousUser(user)
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])
  const ids = {
    link: useId(),
    name: useId(),
    where: useId(),
    country: useId(),
    why: useId(),
    email: useId(),
    kind: useId(),
    official: useId(),
    schedule: useId(),
    start: useId(),
    end: useId(),
    adult: useId(),
    child: useId(),
    parking: useId(),
    priceNote: useId(),
    credit: useId(),
    creditName: useId(),
    error: useId(),
    linkHelp: useId(),
    emailHelp: useId(),
  }
  const linkRef = useRef<HTMLInputElement>(null)
  const lookupTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const prefillOfficial = searchParams.get('official_url') || ''
  const prefillUrl = searchParams.get('url') || prefillOfficial

  const [pastedUrl, setPastedUrl] = useState(prefillUrl)
  const [name, setName] = useState(searchParams.get('name') || '')
  const [summary, setSummary] = useState('')
  const [category, setCategory] = useState('')
  const [experienceType, setExperienceType] = useState<ExperienceType>(
    (searchParams.get('experience_type') as ExperienceType) || 'place'
  )
  const [city, setCity] = useState(searchParams.get('city') || '')
  const [country, setCountry] = useState(searchParams.get('country') || 'United Kingdom')
  const [showCountry, setShowCountry] = useState(
    Boolean(searchParams.get('country') && searchParams.get('country') !== 'United Kingdom')
  )
  const [formattedAddress, setFormattedAddress] = useState(searchParams.get('address') || '')
  const [officialUrl, setOfficialUrl] = useState(
    prefillOfficial && !isSourceOnlyUrl(prefillOfficial) ? prefillOfficial : ''
  )
  const [sourceUrl, setSourceUrl] = useState(prefillUrl)
  const [scheduleType, setScheduleType] = useState<ExperienceScheduleType>(
    (searchParams.get('schedule_type') as ExperienceScheduleType) || 'permanent'
  )
  const [startDate, setStartDate] = useState(searchParams.get('start_date') || '')
  const [endDate, setEndDate] = useState(searchParams.get('end_date') || '')
  const [adultPounds, setAdultPounds] = useState('')
  const [childPounds, setChildPounds] = useState('')
  const [parkingPounds, setParkingPounds] = useState('')
  const [priceNote, setPriceNote] = useState('')
  const [showCredit, setShowCredit] = useState(false)
  const [creditName, setCreditName] = useState('')
  const [guestEmail, setGuestEmail] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [moreOpen, setMoreOpen] = useState(
    Boolean(
      searchParams.get('experience_type') ||
        searchParams.get('schedule_type') ||
        searchParams.get('start_date') ||
        searchParams.get('end_date') ||
        (prefillOfficial && !isSourceOnlyUrl(prefillOfficial))
    )
  )

  const [preview, setPreview] = useState<{
    title: string | null
    location: string | null
    image: string | null
  } | null>(null)
  const [lookingUp, setLookingUp] = useState(false)
  const [liveMatches, setLiveMatches] = useState<PublicMatchCandidate[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<PublicSubmission | null>(null)
  const [shareNote, setShareNote] = useState<string | null>(null)
  const [mySubmissions, setMySubmissions] = useState<PublicSubmission[]>([])

  useEffect(() => {
    if (!signedIn) return
    fetch('/api/experiences/submissions')
      .then((r) => (r.ok ? r.json() : { submissions: [] }))
      .then((d) => setMySubmissions(d.submissions ?? []))
      .catch(() => {})
  }, [signedIn, submitted])

  const applyPastedUrl = (raw: string) => {
    const classified = classifyPastedSuggestUrl(raw)
    setSourceUrl(classified.sourceUrl || raw.trim())
    if (classified.officialUrl) {
      setOfficialUrl((current) => current || classified.officialUrl || '')
    }
    const maps = extractGoogleMapsPlace(raw)
    if (maps.placeName && !name.trim()) setName(maps.placeName)
  }

  const lookupLink = async (raw: string) => {
    const value = withHttp(raw)
    if (!value) {
      setPreview(null)
      return
    }
    try {
      new URL(value)
    } catch {
      return
    }
    applyPastedUrl(value)
    setLookingUp(true)
    try {
      const response = await fetch('/api/metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: value }),
      })
      let metadata: {
        title?: string | null
        description?: string | null
        image?: string | null
        scrapedContent?: string | null
      } | null = response.ok ? await response.json() : null

      if (isTikTokUrl(value) && (!metadata?.title || !metadata?.image)) {
        try {
          const oembedRes = await fetch('/api/oembed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: value }),
          })
          if (oembedRes.ok) {
            const oembed = await oembedRes.json()
            metadata = {
              title: metadata?.title || oembed.title || null,
              description: metadata?.description || oembed.caption_text || oembed.title || null,
              image: metadata?.image || oembed.thumbnail_url || null,
              scrapedContent: metadata?.scrapedContent || oembed.caption_text || oembed.title || null,
            }
          }
        } catch {
          // Lookup is optional. People can still type the name.
        }
      }

      const cleanedTitle = metadata?.title
        ? cleanOGTitle(metadata.title) || metadata.title
        : null
      const usableTitle = cleanedTitle && !isUnusableLookupTitle(cleanedTitle) ? cleanedTitle : null

      if (usableTitle) {
        setName((current) => current.trim() || usableTitle)
      }
      setPreview({
        title: usableTitle || getHostname(value) || 'Your link',
        location: null,
        image: metadata?.image || null,
      })

      try {
        const enrichRes = await fetch('/api/ai-enrich', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: value,
            title: usableTitle,
            description: metadata?.description || metadata?.scrapedContent || null,
            domain: getHostname(value) || null,
            platform: detectPlatform(value) || null,
            scrapedContent: metadata?.scrapedContent || metadata?.description || null,
            multiPlace: true,
          }),
        })
        if (enrichRes.ok) {
          const data = await enrichRes.json()
          const primary =
            Array.isArray(data.places) && data.places.length > 0 ? data.places[0] : data
          const suggestedName =
            primary.placeName || primary.suggestedPlaceName || primary.title || data.suggestedPlaceName
          const suggestedCity = primary.city || primary.suggestedCity || data.suggestedCity
          const suggestedCountry = primary.country || primary.suggestedCountry || data.suggestedCountry
          const suggestedCategory = mapEnrichCategory(
            primary.category || primary.suggestedCategory || data.suggestedCategory
          )
          if (suggestedName) setName((current) => current.trim() || String(suggestedName))
          if (suggestedCity) setCity((current) => current.trim() || String(suggestedCity))
          if (suggestedCountry) {
            setCountry((current) =>
              !current.trim() || current === 'United Kingdom' ? String(suggestedCountry) : current
            )
            if (suggestedCountry !== 'United Kingdom') setShowCountry(true)
          }
          if (suggestedCategory) setCategory((current) => current || suggestedCategory)
          setPreview((current) => ({
            title: (suggestedName && String(suggestedName)) || current?.title || usableTitle,
            location: [suggestedCity, suggestedCountry].filter(Boolean).join(', ') || current?.location || null,
            image: current?.image || metadata?.image || null,
          }))
        }
      } catch {
        // Enrich is optional.
      }
    } catch {
      // Metadata is optional.
    } finally {
      setLookingUp(false)
    }
  }

  const scheduleLookup = (value: string) => {
    if (lookupTimer.current) clearTimeout(lookupTimer.current)
    lookupTimer.current = setTimeout(() => {
      void lookupLink(value)
    }, 500)
  }

  useEffect(() => {
    if (prefillUrl.trim()) {
      void lookupLink(prefillUrl)
    }
    return () => {
      if (lookupTimer.current) clearTimeout(lookupTimer.current)
    }
    // Prefill once from the landing URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (name.trim().length < 3 && !officialUrl.trim()) {
      setLiveMatches([])
      return
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/experiences/match', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            city,
            country,
            officialUrl,
            category: category || 'day_out',
            scheduleType,
            startDate: startDate || null,
            endDate: endDate || null,
          }),
        })
        if (res.ok) {
          const data = await res.json()
          const candidates = (data.candidates ?? []).slice(0, 3).map(
            (m: PublicMatchCandidate & { experienceId?: string }) => ({
              name: m.name,
              slug: m.slug,
              whereLabel: m.whereLabel ?? null,
              relation: m.relation,
            })
          )
          setLiveMatches(candidates)
        }
      } catch {
        // Ignore transient match errors
      }
    }, 450)
    return () => clearTimeout(timer)
  }, [name, city, country, officialUrl, category, scheduleType, startDate, endDate])

  const toPenceOrNull = (val: string): number | null => {
    const trimmed = val.trim()
    if (!trimmed) return null
    const num = Number(trimmed)
    if (!Number.isFinite(num) || num < 0) return null
    return Math.round(num * 100)
  }

  const resetForm = () => {
    setSubmitted(null)
    setPastedUrl('')
    setName('')
    setSummary('')
    setCategory('')
    setOfficialUrl('')
    setSourceUrl('')
    setPreview(null)
    setGuestEmail('')
    setError(null)
    setShareNote(null)
    requestAnimationFrame(() => linkRef.current?.focus())
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const classified = classifyPastedSuggestUrl(withHttp(pastedUrl))
      const res = await fetch('/api/experiences/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_kind: 'new_experience',
          name,
          summary,
          category: category || 'day_out',
          experience_type: experienceType,
          where_label: [city, country].filter(Boolean).join(', ') || null,
          formatted_address: formattedAddress || null,
          city: city || null,
          country: country || 'United Kingdom',
          official_url: officialUrl || classified.officialUrl || null,
          source_url: classified.sourceUrl || sourceUrl || pastedUrl || null,
          schedule_type: scheduleType,
          start_date: startDate || null,
          end_date: endDate || null,
          adult_ticket_pence: toPenceOrNull(adultPounds),
          child_ticket_pence: toPenceOrNull(childPounds),
          parking_pence: toPenceOrNull(parkingPounds),
          price_note: priceNote || null,
          verification_source_url: officialUrl || classified.officialUrl || null,
          show_credit: showCredit,
          credit_display_name: showCredit ? creditName.trim() || null : null,
          submitter_email: signedIn ? null : guestEmail.trim() || null,
          website: honeypot,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || "That didn't work. Try again.")
      }
      setSubmitted(data.submission)
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setSubmitting(false)
    }
  }

  const shareFibi = async () => {
    const url = 'https://www.fibi.world/suggest'
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: 'Share a place you love on FIBI', url })
        return
      }
    } catch {
      // Fall through to copy.
    }
    try {
      await navigator.clipboard.writeText(url)
      setShareNote('Link copied.')
    } catch {
      setShareNote(url)
    }
  }

  const saveHref = (() => {
    const params = new URLSearchParams()
    if (pastedUrl.trim()) params.set('url', pastedUrl.trim())
    else if (submitted?.name) params.set('title', submitted.name)
    const qs = params.toString()
    return qs ? `/add?${qs}` : '/add'
  })()

  if (submitted) {
    return (
      <div
        className="rounded-2xl border border-night-700 bg-night-800 p-6 sm:p-8 space-y-4"
        role="status"
        aria-live="polite"
      >
        <h2 className="text-2xl font-semibold">Thank you! We&apos;ve got {submitted.name}.</h2>
        <p className="text-sm text-mist-muted max-w-xl">
          Our team will check it before it appears on FIBI. Nothing goes public until then.
        </p>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center justify-center min-h-11 px-5 rounded-full bg-sky-400 text-night-950 text-sm font-medium hover:bg-sky-300"
          >
            Suggest another place
          </button>
          {signedIn ? (
            <Link
              href={saveHref}
              className="inline-flex items-center justify-center min-h-11 px-5 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-700"
            >
              Save it to my board
            </Link>
          ) : (
            <Link
              href="/signup?redirect=%2Fsuggest"
              className="inline-flex items-center justify-center min-h-11 px-5 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-700"
            >
              Want to keep your own list of places? Join FIBI free
            </Link>
          )}
        </div>
        <p className="text-sm text-mist-muted">
          Know someone who&apos;d love this?{' '}
          <button
            type="button"
            onClick={() => void shareFibi()}
            className="text-sky-300 hover:text-sky-200 underline-offset-2 hover:underline"
          >
            Share FIBI
          </button>
        </p>
        {shareNote ? (
          <p className="text-xs text-mist-faint" role="status" aria-live="polite">
            {shareNote}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <div className="space-y-10">
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-night-700 bg-night-800/90 p-5 sm:p-8 space-y-6"
      >
        {mounted && !signedIn ? (
          <p className="text-sm text-mist-muted">
            Have an account?{' '}
            <Link href="/login?redirect=%2Fsuggest" className="text-sky-300 hover:text-sky-200">
              Sign in to follow your suggestions
            </Link>
          </p>
        ) : null}

        <div>
          <label htmlFor={ids.link} className="block text-sm font-medium text-mist mb-1.5">
            Paste a link <span className="font-normal text-mist-faint">(optional)</span>
          </label>
          <input
            ref={linkRef}
            id={ids.link}
            type="text"
            inputMode="url"
            autoComplete="url"
            value={pastedUrl}
            aria-describedby={ids.linkHelp}
            onChange={(e) => {
              const value = e.target.value
              setPastedUrl(value)
              applyPastedUrl(value)
              scheduleLookup(value)
            }}
            onPaste={(e) => {
              const text = e.clipboardData.getData('text')
              if (text) scheduleLookup(text)
            }}
            onBlur={() => {
              if (pastedUrl.trim()) void lookupLink(pastedUrl)
            }}
            placeholder="https://…"
            className={FIELD}
          />
          <p id={ids.linkHelp} className="mt-1.5 text-xs text-mist-faint">
            Google Maps, Instagram, TikTok or a website. We&apos;ll fill in what we can.
          </p>
          {lookingUp ? <p className="mt-1.5 text-xs text-mist-muted">Looking up that link…</p> : null}
        </div>

        {preview ? (
          <div className="flex gap-3 items-start rounded-xl border border-night-700 bg-night-900/80 p-3">
            {preview.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={getProxiedImageUrl(preview.image) || preview.image}
                alt=""
                className="w-16 h-16 rounded-xl object-cover shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-xl bg-night-700 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-mist truncate">{preview.title}</p>
              {preview.location ? (
                <p className="text-xs text-sky-300 mt-0.5 truncate">{preview.location}</p>
              ) : null}
            </div>
          </div>
        ) : null}

        {liveMatches.length > 0 ? (
          <div className="rounded-xl border border-sky-400/30 bg-night-900/80 p-4 space-y-2">
            <p className="text-xs font-medium text-sky-300">Already in Discover?</p>
            <ul className="space-y-1.5 text-sm">
              {liveMatches.map((m) => (
                <li key={m.slug} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <Link href={`/discover/${m.slug}`} className="text-mist underline hover:text-sky-300">
                      {m.name}
                    </Link>
                    {m.whereLabel ? <span className="text-mist-faint"> · {m.whereLabel}</span> : null}
                  </span>
                  <span className="text-xs text-mist-faint">
                    {m.relation === 'event_at_venue' ? 'Venue match (separate event ok)' : 'Possible match'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div>
          <label htmlFor={ids.name} className="block text-sm font-medium text-mist mb-1.5">
            Name of the place
          </label>
          <input
            id={ids.name}
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Stourhead House and Garden"
            className={FIELD}
          />
        </div>

        <div>
          <label htmlFor={ids.where} className="block text-sm font-medium text-mist mb-1.5">
            Where is it?
          </label>
          <input
            id={ids.where}
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Town or area"
            className={FIELD}
          />
          {formattedAddress ? (
            <p className="mt-1.5 text-xs text-mist-faint">{formattedAddress}</p>
          ) : null}
          {showCountry ? (
            <div className="mt-3">
              <label htmlFor={ids.country} className="block text-sm font-medium text-mist mb-1.5">
                Country
              </label>
              <input
                id={ids.country}
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className={FIELD}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowCountry(true)}
              className="mt-2 text-xs text-mist-faint hover:text-mist"
            >
              Not in the United Kingdom?
            </button>
          )}
        </div>

        <fieldset>
          <legend className="block text-sm font-medium text-mist mb-2">What kind of place?</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => {
              const pressed = category === c.value
              return (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setCategory(pressed ? '' : c.value)}
                  className={`${CHIP} ${
                    pressed
                      ? 'border-sky-400 bg-sky-400 text-night-950'
                      : 'border-night-600 text-mist hover:bg-night-700'
                  }`}
                >
                  {c.label}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div>
          <label htmlFor={ids.why} className="block text-sm font-medium text-mist mb-1.5">
            Why do you love it? <span className="font-normal text-mist-faint">(optional)</span>
          </label>
          <textarea
            id={ids.why}
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="A line is enough."
            className={`${FIELD} min-h-[5.5rem]`}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {WHY_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                aria-pressed={summary.includes(prompt)}
                onClick={() =>
                  setSummary((current) => {
                    if (current.includes(prompt)) return current
                    return current.trim() ? `${current.trim()} ${prompt}` : prompt
                  })
                }
                className={`${CHIP} ${
                  summary.includes(prompt)
                    ? 'border-sky-400/70 bg-night-700 text-mist'
                    : 'border-night-600 text-mist-muted hover:bg-night-700'
                }`}
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {mounted && !signedIn ? (
          <div>
            <label htmlFor={ids.email} className="block text-sm font-medium text-mist mb-1.5">
              Email <span className="font-normal text-mist-faint">(optional)</span>
            </label>
            <input
              id={ids.email}
              type="email"
              inputMode="email"
              autoComplete="email"
              value={guestEmail}
              aria-describedby={ids.emailHelp}
              onChange={(e) => setGuestEmail(e.target.value)}
              placeholder="you@example.com"
              className={FIELD}
            />
            <p id={ids.emailHelp} className="mt-1.5 text-xs text-mist-faint">
              Only if you&apos;d like us to tell you when it&apos;s live. Never shown publicly.
            </p>
          </div>
        ) : null}

        <div className="border-t border-night-700 pt-4">
          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((open) => !open)}
            className="text-sm font-medium text-sky-300 hover:text-sky-200"
          >
            {moreOpen ? 'Hide extra details' : 'Add more details (optional)'}
          </button>

          {moreOpen ? (
            <div className="mt-5 space-y-5">
              <div>
                <label htmlFor={ids.kind} className="block text-sm font-medium text-mist mb-1.5">
                  Kind of listing
                </label>
                <select
                  id={ids.kind}
                  value={experienceType}
                  onChange={(e) => setExperienceType(e.target.value as ExperienceType)}
                  className={FIELD}
                >
                  {EXPERIENCE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor={ids.official} className="block text-sm font-medium text-mist mb-1.5">
                  Official website (venue or organiser, not a social post)
                </label>
                <input
                  id={ids.official}
                  type="url"
                  value={officialUrl}
                  onChange={(e) => setOfficialUrl(e.target.value)}
                  placeholder="https://..."
                  className={FIELD}
                />
              </div>

              <div>
                <label htmlFor={ids.schedule} className="block text-sm font-medium text-mist mb-1.5">
                  When it runs
                </label>
                <select
                  id={ids.schedule}
                  value={scheduleType}
                  onChange={(e) => setScheduleType(e.target.value as ExperienceScheduleType)}
                  className={FIELD}
                >
                  <option value="permanent">Open year-round</option>
                  <option value="recurring">Recurring annual / seasonal</option>
                  <option value="fixed">Specific dates</option>
                </select>
              </div>

              {scheduleType === 'fixed' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor={ids.start} className="block text-sm font-medium text-mist mb-1.5">
                      Start date
                    </label>
                    <input
                      id={ids.start}
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className={FIELD}
                    />
                  </div>
                  <div>
                    <label htmlFor={ids.end} className="block text-sm font-medium text-mist mb-1.5">
                      End date
                    </label>
                    <input
                      id={ids.end}
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className={FIELD}
                    />
                  </div>
                </div>
              ) : null}

              <div>
                <h2 className="text-sm font-medium text-mist">Typical prices in £ (optional)</h2>
                <p className="text-xs text-mist-faint mt-0.5">
                  Enter 0 if entry or parking is free. Leave blank if unsure.
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor={ids.adult} className="block text-xs text-mist-muted mb-1">
                      Adult ticket (£)
                    </label>
                    <input
                      id={ids.adult}
                      type="number"
                      min="0"
                      step="0.01"
                      value={adultPounds}
                      onChange={(e) => setAdultPounds(e.target.value)}
                      placeholder="e.g. 18"
                      className={FIELD}
                    />
                  </div>
                  <div>
                    <label htmlFor={ids.child} className="block text-xs text-mist-muted mb-1">
                      Child ticket (£)
                    </label>
                    <input
                      id={ids.child}
                      type="number"
                      min="0"
                      step="0.01"
                      value={childPounds}
                      onChange={(e) => setChildPounds(e.target.value)}
                      placeholder="e.g. 9"
                      className={FIELD}
                    />
                  </div>
                  <div>
                    <label htmlFor={ids.parking} className="block text-xs text-mist-muted mb-1">
                      Parking (£)
                    </label>
                    <input
                      id={ids.parking}
                      type="number"
                      min="0"
                      step="0.01"
                      value={parkingPounds}
                      onChange={(e) => setParkingPounds(e.target.value)}
                      placeholder="e.g. 5"
                      className={FIELD}
                    />
                  </div>
                </div>
                <div className="mt-3">
                  <label htmlFor={ids.priceNote} className="block text-xs text-mist-muted mb-1">
                    Pricing note (optional)
                  </label>
                  <input
                    id={ids.priceNote}
                    type="text"
                    value={priceNote}
                    onChange={(e) => setPriceNote(e.target.value)}
                    placeholder="e.g. Free for National Trust members"
                    className={FIELD}
                  />
                </div>
              </div>

              <div className="space-y-3">
                <label htmlFor={ids.credit} className="flex items-start gap-3 text-sm text-mist">
                  <input
                    id={ids.credit}
                    type="checkbox"
                    checked={showCredit}
                    onChange={(e) => setShowCredit(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-night-600 bg-night-900"
                  />
                  <span>
                    Credit me on this listing once it is published
                    <span className="block text-xs text-mist-faint mt-0.5">
                      Off by default. Only the name you type here is shown, never your email or account.
                    </span>
                  </span>
                </label>
                {showCredit ? (
                  <div>
                    <label htmlFor={ids.creditName} className="block text-sm font-medium text-mist mb-1.5">
                      Name to show (40 characters max)
                    </label>
                    <input
                      id={ids.creditName}
                      type="text"
                      maxLength={40}
                      value={creditName}
                      onChange={(e) => setCreditName(e.target.value)}
                      placeholder="e.g. Sophie"
                      className={`${FIELD} sm:w-72`}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <label className="absolute left-[-10000px] top-auto h-px w-px overflow-hidden" aria-hidden>
          Website
          <input
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
        </label>

        {error ? (
          <p id={ids.error} className="text-sm text-rose-300" role="status" aria-live="polite">
            {error}
          </p>
        ) : null}

        <div className="space-y-3">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full sm:w-auto items-center justify-center min-h-11 px-6 rounded-full bg-sky-400 text-night-950 text-sm font-medium hover:bg-sky-300 disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Sending…' : 'Send my suggestion'}
          </button>
          <p className="text-xs text-mist-faint">
            We check every suggestion before it goes public. Your email is never shown.
          </p>
          <Link href="/discover" className="inline-block text-sm text-mist-muted hover:text-mist">
            Back to Discover
          </Link>
        </div>
      </form>

      {signedIn && mySubmissions.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Your suggestions</h2>
          <ul className="space-y-2">
            {mySubmissions.map((sub) => {
              const liveSlug = sub.published_slug
              const live = sub.status === 'approved' && (liveSlug || sub.published_experience_id)
              return (
                <li
                  key={sub.id || sub.name}
                  className="rounded-xl border border-night-700 bg-night-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <p className="font-medium text-mist">{sub.name}</p>
                    {sub.city ? <p className="text-xs text-mist-faint">{sub.city}</p> : null}
                  </div>
                  {live ? (
                    <Link
                      href={`/discover/${liveSlug || sub.published_experience_id}`}
                      className="rounded-full border border-night-600 px-3 py-1 text-xs text-sky-300"
                    >
                      {submissionStatusLabel(sub.status || 'approved')}
                    </Link>
                  ) : (
                    <span className="rounded-full border border-night-600 px-3 py-1 text-xs text-mist-muted">
                      {submissionStatusLabel(sub.status || 'pending')}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

export default function SuggestExperienceForm() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-night-700 bg-night-800/90 p-5 sm:p-8 min-h-[16rem]" />
      }
    >
      <SuggestExperienceFormInner />
    </Suspense>
  )
}
