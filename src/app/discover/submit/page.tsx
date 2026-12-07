'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { useAuth } from '@/lib/useAuth'
import type { ScoredExperienceMatch } from '@/lib/experiences/matching'
import type {
  ExperienceScheduleType,
  ExperienceSubmission,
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

function SubmitExperienceForm() {
  const searchParams = useSearchParams()
  const { user, loading: authLoading } = useAuth()
  const signedIn = !authLoading && !!user && !isAnonymousUser(user)

  const [name, setName] = useState(searchParams.get('name') || '')
  const [summary, setSummary] = useState('')
  const [category, setCategory] = useState('day_out')
  const [experienceType, setExperienceType] = useState<ExperienceType>(
    (searchParams.get('experience_type') as ExperienceType) || 'place'
  )
  const [city, setCity] = useState(searchParams.get('city') || '')
  const [country, setCountry] = useState(searchParams.get('country') || 'United Kingdom')
  const [formattedAddress, setFormattedAddress] = useState(searchParams.get('address') || '')
  const [officialUrl, setOfficialUrl] = useState(searchParams.get('official_url') || '')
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

  const [liveMatches, setLiveMatches] = useState<ScoredExperienceMatch[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<ExperienceSubmission | null>(null)
  const [mySubmissions, setMySubmissions] = useState<ExperienceSubmission[]>([])

  useEffect(() => {
    if (!signedIn) return
    fetch('/api/experiences/submissions')
      .then((r) => (r.ok ? r.json() : { submissions: [] }))
      .then((d) => setMySubmissions(d.submissions ?? []))
      .catch(() => {})
  }, [signedIn, submitted])

  // Check for existing directory places so submitters can see if it's already listed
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
            category,
            scheduleType,
            startDate: startDate || null,
            endDate: endDate || null,
          }),
        })
        if (res.ok) {
          const data = await res.json()
          setLiveMatches((data.candidates ?? []).slice(0, 3))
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/experiences/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_kind: 'new_experience',
          name,
          summary,
          category,
          experience_type: experienceType,
          where_label: [city, country].filter(Boolean).join(', ') || null,
          formatted_address: formattedAddress || null,
          city: city || null,
          country: country || 'UK',
          official_url: officialUrl || null,
          schedule_type: scheduleType,
          start_date: startDate || null,
          end_date: endDate || null,
          adult_ticket_pence: toPenceOrNull(adultPounds),
          child_ticket_pence: toPenceOrNull(childPounds),
          parking_pence: toPenceOrNull(parkingPounds),
          price_note: priceNote || null,
          verification_source_url: officialUrl || null,
          show_credit: showCredit,
          credit_display_name: showCredit ? creditName.trim() || null : null,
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

  if (authLoading) {
    return <p className="text-sm text-mist-muted">Loading…</p>
  }

  if (!signedIn) {
    return (
      <div className="rounded-2xl border border-night-700 bg-night-800 p-6 sm:p-8 space-y-4">
        <h2 className="text-xl font-semibold">Sign in to suggest a place</h2>
        <p className="text-sm text-mist-muted max-w-xl">
          Suggestions are checked by our editors before appearing in Discover. Sign in so you can follow your submission.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href="/login?redirect=%2Fdiscover%2Fsubmit"
            className="inline-flex items-center h-11 px-6 rounded-full bg-sky-400 text-night-950 text-sm font-medium hover:bg-sky-300 transition-colors"
          >
            Sign in
          </Link>
          <Link
            href="/signup?redirect=%2Fdiscover%2Fsubmit"
            className="inline-flex items-center h-11 px-6 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-700 transition-colors"
          >
            Join free
          </Link>
        </div>
      </div>
    )
  }

  if (submitted) {
    return (
      <div className="rounded-2xl border border-night-700 bg-night-800 p-6 sm:p-8 space-y-4">
        <p className="text-xs font-medium uppercase tracking-wide text-sky-300">Sent for review</p>
        <h2 className="text-2xl font-semibold">{submitted.name}</h2>
        <p className="text-sm text-mist-muted max-w-xl">
          Thank you. We check official websites, dates, and pricing before publishing to the shared directory.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              setSubmitted(null)
              setName('')
              setSummary('')
              setOfficialUrl('')
            }}
            className="inline-flex items-center h-10 px-5 rounded-full bg-sky-400 text-night-950 text-sm font-medium hover:bg-sky-300"
          >
            Suggest another place
          </button>
          <Link
            href="/discover"
            className="inline-flex items-center h-10 px-5 rounded-full border border-night-600 text-sm font-medium text-mist hover:bg-night-700"
          >
            Back to Discover
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-10">
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-night-700 bg-night-800/90 p-6 sm:p-8 space-y-6"
      >
        <div className="rounded-xl border border-night-700 bg-night-900/70 p-4 text-xs text-mist-muted">
          Share public facts only — official website, location, dates, and typical entry prices. Your private saves, screenshots, notes, and travel budget are never included.
        </div>

        {liveMatches.length > 0 ? (
          <div className="rounded-xl border border-sky-400/30 bg-night-900/80 p-4 space-y-2">
            <p className="text-xs font-medium text-sky-300">Already in Discover?</p>
            <ul className="space-y-1.5 text-sm">
              {liveMatches.map((m) => (
                <li key={m.experienceId} className="flex flex-wrap items-center justify-between gap-2">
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

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-mist mb-1.5">Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Stourhead House and Garden"
              className="w-full rounded-xl border border-night-600 bg-night-900 px-3.5 py-2.5 text-sm text-mist placeholder:text-mist-faint"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-mist mb-1.5">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-night-600 bg-night-900 px-3.5 py-2.5 text-sm text-mist"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-mist mb-1.5">Kind of listing</label>
            <select
              value={experienceType}
              onChange={(e) => setExperienceType(e.target.value as ExperienceType)}
              className="w-full rounded-xl border border-night-600 bg-night-900 px-3.5 py-2.5 text-sm text-mist"
            >
              {EXPERIENCE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-mist mb-1.5">Town or city</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Warminster"
              className="w-full rounded-xl border border-night-600 bg-night-900 px-3.5 py-2.5 text-sm text-mist placeholder:text-mist-faint"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-mist mb-1.5">Country</label>
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full rounded-xl border border-night-600 bg-night-900 px-3.5 py-2.5 text-sm text-mist"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-mist mb-1.5">
              Official website (venue or organiser, not a social post)
            </label>
            <input
              type="url"
              value={officialUrl}
              onChange={(e) => setOfficialUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-night-600 bg-night-900 px-3.5 py-2.5 text-sm text-mist placeholder:text-mist-faint"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-mist mb-1.5">Short summary</label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="What makes it worth the trip?"
              className="w-full rounded-xl border border-night-600 bg-night-900 px-3.5 py-2.5 text-sm text-mist placeholder:text-mist-faint"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-mist mb-1.5">When it runs</label>
            <select
              value={scheduleType}
              onChange={(e) => setScheduleType(e.target.value as ExperienceScheduleType)}
              className="w-full rounded-xl border border-night-600 bg-night-900 px-3.5 py-2.5 text-sm text-mist"
            >
              <option value="permanent">Open year-round</option>
              <option value="recurring">Recurring annual / seasonal</option>
              <option value="fixed">Specific dates</option>
            </select>
          </div>

          {scheduleType === 'fixed' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-mist mb-1.5">Start date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-night-600 bg-night-900 px-3 py-2.5 text-sm text-mist"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-mist mb-1.5">End date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-night-600 bg-night-900 px-3 py-2.5 text-sm text-mist"
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className="border-t border-night-700 pt-5">
          <h2 className="text-sm font-medium text-mist">Typical prices in £ (optional)</h2>
          <p className="text-xs text-mist-faint mt-0.5">
            Enter 0 if entry or parking is free. Leave blank if unsure.
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs text-mist-muted mb-1">Adult ticket (£)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={adultPounds}
                onChange={(e) => setAdultPounds(e.target.value)}
                placeholder="e.g. 18"
                className="w-full rounded-xl border border-night-600 bg-night-900 px-3 py-2 text-sm text-mist"
              />
            </div>
            <div>
              <label className="block text-xs text-mist-muted mb-1">Child ticket (£)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={childPounds}
                onChange={(e) => setChildPounds(e.target.value)}
                placeholder="e.g. 9"
                className="w-full rounded-xl border border-night-600 bg-night-900 px-3 py-2 text-sm text-mist"
              />
            </div>
            <div>
              <label className="block text-xs text-mist-muted mb-1">Parking (£)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={parkingPounds}
                onChange={(e) => setParkingPounds(e.target.value)}
                placeholder="e.g. 5"
                className="w-full rounded-xl border border-night-600 bg-night-900 px-3 py-2 text-sm text-mist"
              />
            </div>
          </div>
          <div className="mt-3">
            <label className="block text-xs text-mist-muted mb-1">Pricing note (optional)</label>
            <input
              type="text"
              value={priceNote}
              onChange={(e) => setPriceNote(e.target.value)}
              placeholder="e.g. Free for National Trust members"
              className="w-full rounded-xl border border-night-600 bg-night-900 px-3 py-2 text-sm text-mist"
            />
          </div>
        </div>

        <div className="border-t border-night-700 pt-5 space-y-3">
          <label className="flex items-start gap-3 text-sm text-mist">
            <input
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
              <label className="block text-sm font-medium text-mist mb-1.5">Name to show (40 characters max)</label>
              <input
                type="text"
                maxLength={40}
                value={creditName}
                onChange={(e) => setCreditName(e.target.value)}
                placeholder="e.g. Sophie"
                className="w-full sm:w-72 rounded-xl border border-night-600 bg-night-900 px-3.5 py-2.5 text-sm text-mist placeholder:text-mist-faint"
              />
            </div>
          ) : null}
        </div>

        {error ? <p className="text-sm text-rose-300">{error}</p> : null}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center h-11 px-6 rounded-full bg-sky-400 text-night-950 text-sm font-medium hover:bg-sky-300 disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Sending…' : 'Submit for review'}
          </button>
          <Link href="/discover" className="text-sm text-mist-muted hover:text-mist">
            Cancel
          </Link>
        </div>
      </form>

      {mySubmissions.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Your suggestions</h2>
          <ul className="space-y-2">
            {mySubmissions.map((sub) => (
              <li
                key={sub.id}
                className="rounded-xl border border-night-700 bg-night-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <div>
                  <p className="font-medium text-mist">{sub.name}</p>
                  {sub.city ? <p className="text-xs text-mist-faint">{sub.city}</p> : null}
                </div>
                <span className="rounded-full border border-night-600 px-3 py-1 text-xs text-mist-muted capitalize">
                  {sub.status.replace('_', ' ')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

export default function DiscoverSubmitPage() {
  return (
    <div className="max-w-3xl mx-auto px-5 sm:px-8 pt-8 sm:pt-12 pb-16">
      <Link href="/discover" className="text-sm text-sky-300 hover:text-sky-200">
        ← Back to Discover
      </Link>
      <h1 className="mt-4 text-3xl sm:text-4xl font-semibold tracking-tight">
        Suggest a place or event
      </h1>
      <p className="mt-2 text-base text-mist-muted max-w-2xl">
        Know somewhere worth the journey? Share the basics and our team will verify the details for Discover.
      </p>
      <div className="mt-8">
        <Suspense fallback={<p className="text-sm text-mist-muted">Loading…</p>}>
          <SubmitExperienceForm />
        </Suspense>
      </div>
    </div>
  )
}
