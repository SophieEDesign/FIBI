'use client'

import { useEffect, useMemo, useState } from 'react'
import { FilterToggle } from '@/components/DiscoverFilterChips'
import { useAuth } from '@/lib/useAuth'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import type { PlaceOption } from '@/lib/discover/quick-filters'
import { CATEGORY_LABELS, CATEGORY_ORDER, type ExperienceCategory } from '@/lib/discover/types'

import { EMPTY_DEFAULTS, type DiscoverSearchDefaults } from '@/lib/discover/search-defaults'

const BUDGET_PRESETS = [50, 100, 250, 500]

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function upcomingMonths(): Array<{ value: string; label: string }> {
  const now = new Date()
  const out: Array<{ value: string; label: string }> = []
  for (let i = 0; i < 12; i += 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1))
    const month = d.getUTCMonth()
    out.push({
      value: `${d.getUTCFullYear()}-${String(month + 1).padStart(2, '0')}`,
      label: `${MONTHS[month]} ${d.getUTCFullYear()}`,
    })
  }
  return out
}

const field =
  'w-full h-12 px-3.5 rounded-xl border border-night-600 bg-night-900 text-mist text-[15px] placeholder:text-mist-faint focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-transparent'
const label = 'block text-[13px] font-medium text-mist-muted mb-1.5'

export interface DiscoverChipFilters {
  categories: ExperienceCategory[]
  places: PlaceOption[]
  showFree?: boolean
  showFamily?: boolean
  showAdultsOnly?: boolean
  thisMonth?: string | null
}

export default function DiscoverSearch({
  action = '/discover',
  defaults = EMPTY_DEFAULTS,
  submitLabel = 'Explore experiences',
  prefillFromProfile = true,
  idPrefix = 'ds',
  compact = false,
  stacked = false,
  hideCategorySelect = false,
  chipFilters,
  onSubmitted,
}: {
  action?: string
  defaults?: DiscoverSearchDefaults
  submitLabel?: string
  prefillFromProfile?: boolean
  idPrefix?: string
  /** Hides category, stay and distance filters. */
  compact?: boolean
  /** Two columns at every width, for narrow spaces such as the homepage hero. */
  stacked?: boolean
  /** On Discover, category chips replace the dropdown. Other pages keep the select. */
  hideCategorySelect?: boolean
  /** When set, category, place and quick refinements are form controls rather than links. */
  chipFilters?: DiscoverChipFilters
  onSubmitted?: () => void
}) {
  // Wide layout uses six columns from lg. Stacked stays on two so it fits a half-width card.
  const lg2 = stacked ? '' : 'lg:col-span-2'
  const lg6 = stacked ? '' : 'lg:col-span-6'
  const { user } = useAuth()
  const [from, setFrom] = useState(defaults.from)
  const [when, setWhen] = useState(defaults.when)
  const [adults, setAdults] = useState(String(defaults.adults))
  const [ages, setAges] = useState<number[]>(
    defaults.children
      .split(',')
      .map((v) => Number(v))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 17)
  )
  const [budget, setBudget] = useState(defaults.budget)
  const [category, setCategory] = useState(defaults.category)
  const [stay, setStay] = useState(defaults.stay)
  const [miles, setMiles] = useState(defaults.miles)
  const [hours, setHours] = useState(defaults.hours)
  const [q, setQ] = useState(defaults.q)
  const [place, setPlace] = useState(defaults.place ?? '')
  const [free, setFree] = useState(defaults.free === '1')
  const [family, setFamily] = useState(defaults.family === '1')
  const [adultsOnly, setAdultsOnly] = useState(defaults.adultsOnly === '1')
  const [profileNote, setProfileNote] = useState<string | null>(null)
  const months = useMemo(upcomingMonths, [])
  const useChips = Boolean(chipFilters) && !compact

  // A signed-in person with a travel profile does not have to type it all again.
  useEffect(() => {
    if (!prefillFromProfile || !user || isAnonymousUser(user) || defaults.from) return
    let cancelled = false
    ;(async () => {
      try {
        const response = await fetch('/api/travel-profile')
        if (!response.ok) return
        const body = await response.json()
        const profile = body.profile as {
          originPostcode?: string | null
          originTown?: string | null
          adults: number
          childAges: number[]
        } | null
        if (!profile || cancelled) return
        const start = profile.originPostcode || profile.originTown
        if (start) setFrom(start)
        setAdults(String(profile.adults))
        setAges(profile.childAges)
        setProfileNote('Using your home. Change Where from if you are starting somewhere else.')
      } catch {
        // The form still works without a profile.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user, prefillFromProfile, defaults.from])

  function setChildCount(count: number) {
    setAges((previous) => {
      if (count <= previous.length) return previous.slice(0, count)
      return [...previous, ...Array.from({ length: count - previous.length }, () => 7)]
    })
  }

  return (
    <form
      action={action}
      method="get"
      className="text-left"
      aria-label="Discover experiences"
      onSubmit={() => onSubmitted?.()}
    >
      {useChips ? (
        <>
          {free ? <input type="hidden" name="free" value="1" /> : null}
          {family ? <input type="hidden" name="family" value="1" /> : null}
          {adultsOnly ? <input type="hidden" name="adults_only" value="1" /> : null}
          {place ? <input type="hidden" name="place" value={place} /> : null}
          {hideCategorySelect && category ? <input type="hidden" name="category" value={category} /> : null}
        </>
      ) : (
        <>
          {defaults.free ? <input type="hidden" name="free" value={defaults.free} /> : null}
          {defaults.family ? <input type="hidden" name="family" value={defaults.family} /> : null}
          {defaults.adultsOnly ? <input type="hidden" name="adults_only" value={defaults.adultsOnly} /> : null}
          {defaults.place ? <input type="hidden" name="place" value={defaults.place} /> : null}
        </>
      )}
      {defaults.season ? <input type="hidden" name="season" value={defaults.season} /> : null}
      {defaults.mpg ? <input type="hidden" name="mpg" value={defaults.mpg} /> : null}
      {defaults.fuel ? <input type="hidden" name="fuel" value={defaults.fuel} /> : null}
      {useChips && chipFilters ? (
        <div className="mb-5 space-y-5">
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-mist">Category</legend>
            <div className="flex flex-wrap gap-2">
              <FilterToggle label="Anything" active={!category} onClick={() => setCategory('')} />
              {chipFilters.categories.map((key) => (
                <FilterToggle
                  key={key}
                  label={CATEGORY_LABELS[key]}
                  active={category === key}
                  onClick={() => setCategory(category === key ? '' : key)}
                />
              ))}
            </div>
          </fieldset>
          {chipFilters.places.length > 0 ? (
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium text-mist">Place</legend>
              <div className="flex flex-wrap gap-2">
                {chipFilters.places.map((option) => (
                  <FilterToggle
                    key={option.slug}
                    label={option.label}
                    active={place === option.slug}
                    onClick={() => setPlace(place === option.slug ? '' : option.slug)}
                  />
                ))}
              </div>
            </fieldset>
          ) : null}
          {chipFilters.showFree || chipFilters.showFamily || chipFilters.showAdultsOnly || chipFilters.thisMonth ? (
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium text-mist">Quick refinements</legend>
              <div className="flex flex-wrap gap-2">
                {chipFilters.showFree ? (
                  <FilterToggle label="Free" active={free} onClick={() => setFree((value) => !value)} />
                ) : null}
                {chipFilters.thisMonth ? (
                  <FilterToggle
                    label="This month"
                    active={when === chipFilters.thisMonth}
                    onClick={() => setWhen(when === chipFilters.thisMonth ? 'any' : chipFilters.thisMonth!)}
                  />
                ) : null}
                {chipFilters.showFamily ? (
                  <FilterToggle label="Family" active={family} onClick={() => setFamily((value) => !value)} />
                ) : null}
                {chipFilters.showAdultsOnly ? (
                  <FilterToggle label="Adults only" active={adultsOnly} onClick={() => setAdultsOnly((value) => !value)} />
                ) : null}
              </div>
            </fieldset>
          ) : null}
        </div>
      ) : null}
      <div className={`grid gap-4 sm:grid-cols-2 ${stacked ? '' : 'lg:grid-cols-6'}`}>
        <div className={`sm:col-span-2 ${lg2}`}>
          <label htmlFor={`${idPrefix}-q`} className={label}>
            What would you love to do?
          </label>
          <input
            id={`${idPrefix}-q`}
            name="q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Days out, festivals, food, getaways…"
            className={field}
          />
        </div>

        {compact || hideCategorySelect ? null : (
          <div className={lg2}>
            <label htmlFor={`${idPrefix}-category`} className={label}>
              What kind of thing
            </label>
            <select id={`${idPrefix}-category`} name="category" value={category} onChange={(e) => setCategory(e.target.value)} className={field}>
              <option value="">Anything</option>
              {CATEGORY_ORDER.map((key) => (
                <option key={key} value={key}>
                  {CATEGORY_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={`sm:col-span-2 ${lg2}`}>
          <label htmlFor={`${idPrefix}-from`} className={label}>
            Where from? <span className="font-normal text-mist-faint">(optional)</span>
          </label>
          <input
            id={`${idPrefix}-from`}
            name="from"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value)
              if (profileNote) setProfileNote(null)
            }}
            placeholder="Your home, or somewhere else"
            autoComplete="postal-code"
            className={field}
          />
          <p className="mt-1.5 text-xs text-mist-faint">
            Used to work out the miles. Change it if you are starting somewhere else.
          </p>
        </div>

        <div className={stacked ? 'sm:col-span-2' : 'lg:col-span-2'}>
          <label htmlFor={`${idPrefix}-when`} className={label}>
            When
          </label>
          <select id={`${idPrefix}-when`} name="when" value={when} onChange={(e) => setWhen(e.target.value)} className={field}>
            <option value="any">Anytime</option>
            {months.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {compact ? (
          <>
            <input type="hidden" name="category" value={category} />
            <input type="hidden" name="stay" value={stay} />
            <input type="hidden" name="miles" value={miles} />
            <input type="hidden" name="hours" value={hours} />
            <input type="hidden" name="adults" value={adults} />
            <input type="hidden" name="children" value={ages.join(',')} />
            <input type="hidden" name="budget" value={budget} />
          </>
        ) : (
          <details className={`sm:col-span-2 ${lg6}`}>
            <summary className="cursor-pointer text-sm text-sky-300 select-none">
              Preferences · budget, people and more
            </summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor={`${idPrefix}-adults`} className={label}>
                  Adults
                </label>
                <select id={`${idPrefix}-adults`} name="adults" value={adults} onChange={(e) => setAdults(e.target.value)} className={field}>
                  {[0, 1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor={`${idPrefix}-children`} className={label}>
                  Children
                </label>
                <select
                  id={`${idPrefix}-children`}
                  value={ages.length}
                  onChange={(e) => setChildCount(Number(e.target.value))}
                  className={field}
                >
                  {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <input type="hidden" name="children" value={ages.join(',')} />
              </div>

              <div>
                <label htmlFor={`${idPrefix}-stay`} className={label}>
                  Day trip or overnight
                </label>
                <select id={`${idPrefix}-stay`} name="stay" value={stay} onChange={(e) => setStay(e.target.value)} className={field}>
                  <option value="any">Either</option>
                  <option value="day">Day trip</option>
                  <option value="overnight">Overnight stay</option>
                </select>
              </div>

              {ages.length > 0 ? (
                <div className="sm:col-span-2 lg:col-span-3">
                  <p className={label}>Children&apos;s ages</p>
                  <div className="flex flex-wrap gap-2">
                    {ages.map((age, index) => (
                      <select
                        key={index}
                        aria-label={`Age of child ${index + 1}`}
                        value={age}
                        onChange={(e) => setAges((prev) => prev.map((a, i) => (i === index ? Number(e.target.value) : a)))}
                        className={`${field} !w-24`}
                      >
                        {Array.from({ length: 18 }, (_, n) => (
                          <option key={n} value={n}>
                            {n === 0 ? 'Under 1' : n}
                          </option>
                        ))}
                      </select>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="sm:col-span-2 lg:col-span-3">
                <label htmlFor={`${idPrefix}-budget`} className={label}>
                  Total budget for everyone <span className="font-normal text-mist-faint">(optional)</span>
                </label>
                <div className="relative max-w-xs">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mist-muted" aria-hidden>
                    £
                  </span>
                  <input
                    id={`${idPrefix}-budget`}
                    name="budget"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    inputMode="decimal"
                    placeholder="Optional"
                    className={`${field} pl-7`}
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {BUDGET_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setBudget(String(n))}
                      className={`h-8 px-3 rounded-full border text-xs font-medium transition-colors ${
                        budget === String(n)
                          ? 'bg-sky-400 text-night-950 border-sky-400'
                          : 'border-night-600 text-mist-muted hover:text-mist hover:border-sky-400/60'
                      }`}
                    >
                      £{n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor={`${idPrefix}-miles`} className={label}>
                  Travel distance, one way
                </label>
                <select id={`${idPrefix}-miles`} name="miles" value={miles} onChange={(e) => setMiles(e.target.value)} className={field}>
                  <option value="">Any distance</option>
                  <option value="25">Up to 25 miles</option>
                  <option value="50">Up to 50 miles</option>
                  <option value="100">Up to 100 miles</option>
                  <option value="200">Up to 200 miles</option>
                  <option value="300">Up to 300 miles</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${idPrefix}-hours`} className={label}>
                  Journey time, one way
                </label>
                <select id={`${idPrefix}-hours`} name="hours" value={hours} onChange={(e) => setHours(e.target.value)} className={field}>
                  <option value="">Any time</option>
                  <option value="1">Up to 1 hour</option>
                  <option value="2">Up to 2 hours</option>
                  <option value="3">Up to 3 hours</option>
                  <option value="4">Up to 4 hours</option>
                  <option value="6">Up to 6 hours</option>
                </select>
                <p className="mt-1.5 text-xs text-mist-faint">Driving time, estimated.</p>
              </div>
            </div>
          </details>
        )}
      </div>

      <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <button
          type="submit"
          className="h-12 px-7 rounded-full bg-sky-400 text-night-950 text-base font-medium shadow-soft-lg hover:bg-sky-300 active:scale-[0.985] transition"
        >
          {submitLabel}
        </button>
        {profileNote ? <p className="text-sm text-mist-muted">{profileNote}</p> : null}
        <p className="text-sm text-mist-faint sm:ml-auto">Browse freely. Budget and party size are optional.</p>
      </div>
    </form>
  )
}
