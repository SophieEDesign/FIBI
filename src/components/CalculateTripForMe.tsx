'use client'

import { useId, useMemo, useState, type ReactNode } from 'react'
import { AnalyticsEvents, trackEvent } from '@/lib/analytics'
import { formatPriceRange, penceToPoundsInput, poundsToPence } from '@/lib/costing/currency'
import { tripTotalLabel, tripTotalNote } from '@/lib/costing/trip-total'
import type { TransportMode } from '@/lib/costing/types'
import {
  DEFAULT_CHILD_AGE,
  VIEWER_TRANSPORTS,
  VIEWER_TRIP_MAX_PENCE,
  defaultViewerOptions,
  estimateViewerTrip,
  toViewerPlaces,
  type ViewerOptions,
  type ViewerOrigin,
  type ViewerPlace,
} from '@/lib/costing/viewer-trip'
import type { CanonicalExperienceCostBaseline } from '@/lib/experiences/mappers'
import type { SavedItem } from '@/types/database'

type PlaceInput = Pick<
  SavedItem,
  'id' | 'url' | 'title' | 'place_name' | 'latitude' | 'longitude' | 'planned_date' | 'experience_kind' | 'experience_id'
> & { experience_slug?: string | null }

interface CalculateTripForMeProps {
  places: PlaceInput[]
  source: 'share' | 'public_board'
}

interface Basis {
  from: string
  origin: ViewerOrigin
  places: ViewerPlace[]
  baselines: Record<string, CanonicalExperienceCostBaseline>
}

const INPUT =
  'h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 focus-visible:outline-none focus-visible:shadow-[var(--focus-ring)]'
const LINK =
  'inline-flex min-h-10 items-center rounded-lg text-sm font-medium text-[color:var(--text-link)] hover:text-[color:var(--text-link-hover)] focus-visible:outline-none focus-visible:shadow-[var(--focus-ring)]'
const LABEL = 'mb-1 block text-xs font-medium text-gray-600'

function readMoney(draft: string | undefined): number | null {
  if (draft == null) return null
  const pence = poundsToPence(draft)
  if (pence == null || pence === 'invalid' || pence > VIEWER_TRIP_MAX_PENCE) return null
  return pence
}

function moneyInvalid(draft: string | undefined): boolean {
  return draft != null && draft.trim() !== '' && draft.trim() !== '£' && readMoney(draft) == null
}

function clampInt(value: string, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value))
  if (value.trim() === '' || !Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, n))
}

function MoneyField({
  value,
  onChange,
  placeholder,
  id,
  ariaLabel,
  className = '',
}: {
  value: string
  onChange: (next: string) => void
  placeholder?: number | null
  id?: string
  ariaLabel?: string
  className?: string
}) {
  const invalid = moneyInvalid(value)
  return (
    <span className={`relative block ${className}`}>
      <span aria-hidden className="pointer-events-none absolute left-3 top-2.5 text-sm leading-5 text-gray-600">
        £
      </span>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={penceToPoundsInput(placeholder)}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        className={`${INPUT} pl-7`}
      />
      {invalid ? <span className="mt-1 block text-xs text-gray-600">Use a number, like 12.50</span> : null}
    </span>
  )
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1 text-xs text-gray-600">{hint}</p> : null}
    </div>
  )
}

function amount(r: { lowPence: number; highPence: number } | null | undefined): string | null {
  return r ? formatPriceRange(r.lowPence, r.highPence) : null
}

export default function CalculateTripForMe({ places, source }: CalculateTripForMeProps) {
  const uid = useId()
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState('')
  const [adults, setAdults] = useState(2)
  const [childAges, setChildAges] = useState<number[]>([])
  const [transport, setTransport] = useState<TransportMode>('car')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [basis, setBasis] = useState<Basis | null>(null)
  const [breakdownOpen, setBreakdownOpen] = useState(false)

  const fid = (name: string) => `${uid}-${name}`
  const draft = (key: string) => drafts[key] ?? ''
  const setDraft = (key: string) => (value: string) => setDrafts((prev) => ({ ...prev, [key]: value }))

  const options = useMemo<ViewerOptions>(() => {
    const next: ViewerOptions = {
      ...defaultViewerOptions(adults, childAges),
      transport,
      travelGroupPence: readMoney(drafts[`travel:${transport}`]),
      adultFarePence: readMoney(drafts[`fare:${transport}`]),
      childFarePence: readMoney(drafts[`childFare:${transport}`]),
      parkingPence: readMoney(drafts.parking),
      foodPencePerPersonPerDay: readMoney(drafts.food),
      stayPencePerNight: readMoney(drafts.stay),
    }
    for (const place of basis?.places ?? []) {
      const adultPence = readMoney(drafts[`place:${place.id}`])
      const childPence = readMoney(drafts[`child:${place.id}`])
      if (adultPence != null || childPence != null) next.places[place.id] = { adultPence, childPence }
    }
    const list = basis?.places ?? []
    for (let i = 0; i < list.length - 1; i++) {
      const key = `${list[i].id}:${list[i + 1].id}`
      const pence = readMoney(drafts[`leg:${key}`])
      if (pence != null) next.legs[key] = pence
    }
    return next
  }, [adults, childAges, transport, drafts, basis])

  const trip = useMemo(
    () => (basis ? estimateViewerTrip(basis.places, basis.origin, basis.baselines, options) : null),
    [basis, options]
  )

  const run = async () => {
    if (!from.trim() || loading) return
    setLoading(true)
    setError(null)
    const submitted = from.trim()
    const viewerPlaces = toViewerPlaces(places)
    try {
      const res = await fetch('/api/trips/personalise-cost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: submitted, adults, childAges, places: viewerPlaces }),
      })
      const data = await res.json()
      if (!res.ok || !data.origin) throw new Error(data.error || "That didn't work. Try again.")
      setBasis({ from: submitted, origin: data.origin, places: viewerPlaces, baselines: data.baselines ?? {} })
      trackEvent(AnalyticsEvents.calculateTripForMe, { source, place_count: places.length })
    } catch (err) {
      setError(err instanceof Error && !(err instanceof SyntaxError || err instanceof TypeError) ? err.message : "That didn't work. Try again.")
      setBasis(null)
    } finally {
      setLoading(false)
    }
  }

  if (places.length === 0) return null

  const total = trip?.total
  const note = total ? tripTotalNote(total) : null
  const hasChildren = childAges.length > 0
  const fareMode = transport !== 'car' && transport !== 'walk_or_local'
  const unpriced = trip?.places.filter((p) => p.adultPence == null) ?? []
  const lines = total?.breakdown ?? {}

  const summary: [string, string | null][] = trip
    ? [
        ['Getting there', amount(lines.travel)],
        ['Parking', amount(lines.parking)],
        ['Food', amount(lines.food)],
        ['Places', amount(lines.tickets)],
        ['Stay', amount(lines.accommodation)],
        ['Extras', amount(lines.extras)],
        ['Between places', amount(lines.expenses)],
      ]
    : []

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-gray-900">Calculate this trip for me</h3>
          <p className="mt-1 text-sm text-gray-600">
            Use your own starting point. The original board stays as it is.
          </p>
        </div>
        {!open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex h-10 shrink-0 items-center rounded-full bg-sky-500 px-4 text-sm font-medium text-white hover:bg-sky-600"
          >
            Estimate for me
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="mt-4 space-y-3">
          <form
            className="grid gap-3 sm:grid-cols-[1fr_auto_auto]"
            onSubmit={(e) => {
              e.preventDefault()
              void run()
            }}
          >
            <div>
              <label htmlFor={fid('from')} className={LABEL}>
                Starting postcode or town
              </label>
              <input
                id={fid('from')}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                placeholder="SO50 5AA or Eastleigh"
                className={INPUT}
              />
            </div>
            <div>
              <label htmlFor={fid('adults')} className={LABEL}>
                Adults
              </label>
              <input
                id={fid('adults')}
                type="number"
                min={1}
                max={12}
                value={adults}
                onChange={(e) => setAdults(clampInt(e.target.value, 1, 12, 1))}
                className={`${INPUT} sm:w-24`}
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={loading || !from.trim()}
                className="h-10 w-full rounded-full bg-sky-500 px-4 text-sm font-medium text-white hover:bg-sky-600 disabled:opacity-60 sm:w-auto"
              >
                {loading ? 'Estimating…' : 'See estimate'}
              </button>
            </div>
          </form>
          {error ? <p className="text-sm text-amber-700">{error}</p> : null}
          {basis && from.trim() !== basis.from && !loading ? (
            <p className="text-sm text-gray-600">Choose See estimate to use your new starting point.</p>
          ) : null}
          {trip && total && basis ? (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 sm:p-4">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <div aria-live="polite">
                  <p className="text-lg font-semibold text-gray-900">{tripTotalLabel(total)}</p>
                  <p className="mt-1 text-sm text-gray-600">From {basis.origin.label}</p>
                  {note ? <p className="mt-1 text-sm text-gray-600">{note}</p> : null}
                  {total.complete && total.perPersonLowPence != null && total.perPersonHighPence != null ? (
                    <p className="mt-1 text-sm text-gray-600">
                      About {formatPriceRange(total.perPersonLowPence, total.perPersonHighPence)} a person.
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setBreakdownOpen((v) => !v)}
                  aria-expanded={breakdownOpen}
                  aria-controls={fid('breakdown')}
                  className={LINK}
                >
                  {breakdownOpen ? 'Hide breakdown' : 'See the breakdown'}
                </button>
              </div>

              {breakdownOpen ? (
                <div id={fid('breakdown')} className="mt-3 space-y-6 border-t border-gray-200 pt-4">
                  <section aria-labelledby={fid('shared')}>
                    <h4 id={fid('shared')} className="mb-3 text-sm font-semibold text-gray-900">
                      For the whole trip
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field id={fid('children')} label="Children">
                        <input
                          id={fid('children')}
                          type="number"
                          min={0}
                          max={8}
                          value={childAges.length}
                          onChange={(e) => {
                            const n = clampInt(e.target.value, 0, 8, 0)
                            setChildAges((prev) => Array.from({ length: n }, (_, i) => prev[i] ?? DEFAULT_CHILD_AGE))
                          }}
                          className={INPUT}
                        />
                      </Field>
                      <Field id={fid('transport')} label="How you'll get there">
                        <select
                          id={fid('transport')}
                          value={transport}
                          onChange={(e) => setTransport(e.target.value as TransportMode)}
                          className={INPUT}
                        >
                          {VIEWER_TRANSPORTS.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </Field>

                      {hasChildren && trip.usesAgeRules ? (
                        <div className="sm:col-span-2">
                          <p className={LABEL}>Children&apos;s ages</p>
                          <div className="flex flex-wrap gap-2">
                            {childAges.map((age, i) => (
                              <input
                                key={i}
                                type="number"
                                min={0}
                                max={17}
                                value={age}
                                aria-label={`Age of child ${i + 1}`}
                                onChange={(e) => {
                                  const nextAge = clampInt(e.target.value, 0, 17, DEFAULT_CHILD_AGE)
                                  setChildAges((prev) => prev.map((a, j) => (j === i ? nextAge : a)))
                                }}
                                className={`${INPUT} !w-20`}
                              />
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {fareMode ? (
                        <>
                          <Field
                            id={fid('fare')}
                            label="Return fare for one adult"
                            hint={
                              trip.defaults.adultFarePence != null && options.adultFarePence == null
                                ? 'A typical fare. Type your own to change it.'
                                : undefined
                            }
                          >
                            <MoneyField
                              id={fid('fare')}
                              value={draft(`fare:${transport}`)}
                              onChange={setDraft(`fare:${transport}`)}
                              placeholder={trip.defaults.adultFarePence}
                            />
                          </Field>
                          {hasChildren ? (
                            <Field id={fid('childFare')} label="Return fare for one child">
                              <MoneyField
                                id={fid('childFare')}
                                value={draft(`childFare:${transport}`)}
                                onChange={setDraft(`childFare:${transport}`)}
                                placeholder={options.adultFarePence ?? trip.defaults.childFarePence}
                              />
                            </Field>
                          ) : null}
                        </>
                      ) : (
                        <Field
                          id={fid('travel')}
                          label={transport === 'car' ? 'Fuel for the return journey' : 'Local travel for everyone'}
                          hint={
                            trip.defaults.travelGroup && options.travelGroupPence == null
                              ? total.missingShared.includes('Travel')
                                ? `About ${amount(trip.defaults.travelGroup)}. Add a figure to cover places without a location.`
                                : `About ${amount(trip.defaults.travelGroup)}. Type your own to change it.`
                              : transport === 'walk_or_local'
                                ? 'Free unless you add a price.'
                                : undefined
                          }
                        >
                          <MoneyField
                            id={fid('travel')}
                            value={draft(`travel:${transport}`)}
                            onChange={setDraft(`travel:${transport}`)}
                          />
                        </Field>
                      )}

                      {transport === 'car' ? (
                        <Field id={fid('parking')} label="Parking for a day" hint="Type 0 if parking is free.">
                          <MoneyField
                            id={fid('parking')}
                            value={draft('parking')}
                            onChange={setDraft('parking')}
                            placeholder={trip.defaults.parkingPence}
                          />
                        </Field>
                      ) : null}

                      <Field id={fid('food')} label="Food for one person a day">
                        <MoneyField
                          id={fid('food')}
                          value={draft('food')}
                          onChange={setDraft('food')}
                          placeholder={trip.defaults.foodPencePerPersonPerDay}
                        />
                      </Field>

                      {trip.hasStay ? (
                        <Field id={fid('stay')} label="A room for one night">
                          <MoneyField
                            id={fid('stay')}
                            value={draft('stay')}
                            onChange={setDraft('stay')}
                            placeholder={trip.defaults.stayPencePerNight}
                          />
                        </Field>
                      ) : null}
                    </div>
                  </section>

                  <section aria-labelledby={fid('places')}>
                    <div className="flex flex-wrap items-center justify-between gap-x-3">
                      <h4 id={fid('places')} className="text-sm font-semibold text-gray-900">
                        Places
                      </h4>
                      {unpriced.length > 1 ? (
                        <button
                          type="button"
                          className={LINK}
                          onClick={() =>
                            setDrafts((prev) => {
                              const next = { ...prev }
                              for (const p of unpriced) next[`place:${p.id}`] = '0'
                              return next
                            })
                          }
                        >
                          Mark the rest free
                        </button>
                      ) : null}
                    </div>
                    <p className="mb-2 text-xs text-gray-600">
                      What it costs one adult to go in or take part. Food goes above, once for the day.
                      {hasChildren ? ' Children pay your price unless you set a child price.' : ''}
                    </p>
                    <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200">
                      {trip.places.map((p) => {
                        const key = `place:${p.id}`
                        const own = options.places[p.id]?.adultPence ?? null
                        const free = p.adultPence === 0
                        const baselineFree = p.fromDirectory && free
                        return (
                          <li key={p.id} className={`flex flex-col gap-2 px-3 py-3 ${hasChildren ? '' : 'md:flex-row md:items-center md:justify-between'}`}>
                            <div className="min-w-0">
                              <p className="break-words text-sm text-gray-900">{p.title}</p>
                              <p className="text-xs text-gray-600">
                                {[
                                  p.isStay ? 'Included in your stay' : amount(p.group) ?? 'Needs a price',
                                  p.fromDirectory ? 'Directory price' : null,
                                  p.extras ? `Plus ${amount(p.extras)} in extras` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>
                            {!p.isStay ? (
                              <div className="flex shrink-0 flex-wrap items-start gap-2">
                                <MoneyField
                                  className="w-28"
                                  value={draft(key)}
                                  onChange={(v) => setDrafts((prev) => ({ ...prev, [key]: v, ...(v === '' ? { [`child:${p.id}`]: '' } : {}) }))}
                                  placeholder={p.fromDirectory ? p.adultPence : null}
                                  ariaLabel={`Adult price for ${p.title}`}
                                />
                                {p.needsChildPrice ? (
                                  <label className="flex items-start gap-2">
                                    <span className="pt-2.5 text-xs leading-5 text-gray-600">Child</span>
                                    <MoneyField
                                      className="w-28"
                                      value={draft(`child:${p.id}`)}
                                      onChange={setDraft(`child:${p.id}`)}
                                      placeholder={p.childPence}
                                      ariaLabel={`Child price for ${p.title}`}
                                    />
                                  </label>
                                ) : null}
                                {!baselineFree ? (
                                  <button
                                    type="button"
                                    aria-pressed={own === 0}
                                    aria-label={`Mark ${p.title} as free`}
                                    onClick={() =>
                                      setDrafts((prev) => ({
                                        ...prev,
                                        [key]: own === 0 ? '' : '0',
                                        [`child:${p.id}`]: '',
                                      }))
                                    }
                                    className={`h-10 rounded-full border px-3 text-sm font-medium focus-visible:outline-none focus-visible:shadow-[var(--focus-ring)] ${
                                      own === 0
                                        ? 'border-[color:var(--border-brand)] bg-[color:var(--accent-soft)] text-[color:var(--text-link)]'
                                        : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                                    }`}
                                  >
                                    Free
                                  </button>
                                ) : null}
                              </div>
                            ) : null}
                          </li>
                        )
                      })}
                    </ul>
                  </section>

                  {trip.legs.length > 0 ? (
                    <details>
                      <summary className="cursor-pointer text-sm font-semibold text-gray-900">
                        Between places{' '}
                        <span className="font-normal text-gray-600">
                          ({Object.keys(options.legs).length > 0 ? `${Object.keys(options.legs).length} priced` : 'optional'})
                        </span>
                      </summary>
                      <p className="my-2 text-xs text-gray-600">
                        Add the cost for everyone if a journey costs something.
                      </p>
                      <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200">
                        {trip.legs.map((leg) => {
                          const key = `leg:${leg.key}`
                          const suggestion =
                            leg.suggestedHighPence != null && leg.suggestedHighPence > 0
                              ? Math.max(100, Math.round(leg.suggestedHighPence / 100) * 100)
                              : null
                          return (
                            <li key={leg.key} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                              <span className="min-w-0 break-words text-sm text-gray-900">
                                {leg.fromTitle} to {leg.toTitle}
                              </span>
                              <span className="flex shrink-0 flex-wrap items-start gap-3 sm:flex-row-reverse">
                                <MoneyField
                                  className="w-28"
                                  value={draft(key)}
                                  onChange={setDraft(key)}
                                  ariaLabel={`Cost from ${leg.fromTitle} to ${leg.toTitle}`}
                                />
                                {suggestion != null && options.legs[leg.key] == null ? (
                                  <button
                                    type="button"
                                    className={LINK}
                                    onClick={() => setDraft(key)(penceToPoundsInput(suggestion))}
                                  >
                                    Use £{penceToPoundsInput(suggestion)}
                                  </button>
                                ) : null}
                              </span>
                            </li>
                          )
                        })}
                      </ul>
                    </details>
                  ) : null}

                  {summary.some(([, v]) => v) ? (
                    <dl className="space-y-1 text-sm">
                      {summary.map(([name, value]) =>
                        value ? (
                          <div key={name} className="flex justify-between gap-3">
                            <dt className="text-gray-600">{name}</dt>
                            <dd className="font-medium text-gray-900">{value}</dd>
                          </div>
                        ) : null
                      )}
                    </dl>
                  ) : null}

                  <details className="text-sm text-gray-600">
                    <summary className="cursor-pointer text-gray-700">How this is worked out</summary>
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      {trip.assumptions.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ul>
                  </details>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
