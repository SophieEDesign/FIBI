'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { calculateCost } from '@/lib/costing/calculate'
import { formatGbp, formatPriceRange } from '@/lib/costing/currency'
import { formToInput, inputToForm, type CostFormState, type FormErrors } from '@/lib/costing/form'
import type { CostEstimate, CostEstimateInput, FoodMode, FuelType, LineKey, TransportMode } from '@/lib/costing/types'
import { ConfidenceBadge, PriceStatusBadge, type Tone } from '@/components/PriceStatusBadge'

const TONES = {
  night: {
    card: 'bg-night-800 border-night-700 text-mist',
    inset: 'bg-night-900 border-night-700',
    muted: 'text-mist-muted',
    faint: 'text-mist-faint',
    input:
      'bg-night-900 border-night-600 text-mist placeholder:text-mist-faint focus:ring-2 focus:ring-sky-400 focus:border-transparent',
    divide: 'divide-night-700',
    button: 'bg-sky-400 text-night-950 hover:bg-sky-300',
    buttonQuiet: 'border-night-600 text-mist hover:bg-night-700',
    error: 'text-red-300',
    accent: 'text-sky-300',
  },
  app: {
    card: 'bg-white border-gray-200 text-gray-900',
    inset: 'bg-gray-50 border-gray-200',
    muted: 'text-gray-500',
    faint: 'text-gray-400',
    input:
      'bg-white border-gray-300 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-sky-400 focus:border-transparent',
    divide: 'divide-gray-200',
    button: 'bg-accent text-white hover:bg-accent-hover',
    buttonQuiet: 'border-gray-300 text-gray-800 hover:bg-gray-50',
    error: 'text-red-700',
    accent: 'text-sky-700',
  },
} as const

const TRANSPORT_LABELS: Record<TransportMode, string> = {
  car: 'Car',
  train: 'Train',
  coach: 'Coach',
  flight: 'Flight',
  ferry: 'Ferry',
  walk_or_local: 'Walk or local',
}

/** Which price line each box belongs to. Typing in a box marks that line as your own figure. */
const FIELD_LINE: Partial<Record<keyof CostFormState, LineKey>> = {
  adultFare: 'travel',
  childFare: 'travel',
  parking: 'parking',
  tolls: 'tolls',
  transfers: 'transfers',
  adultTicket: 'tickets',
  childTicket: 'tickets',
  foodAllowance: 'food',
  foodGroup: 'food',
  stayPerNight: 'accommodation',
  extras: 'extras',
}

function lineAmount(line: CostEstimate['lines'][number]): string {
  if (line.optional && line.lowPence == null) return 'Not included'
  if (!line.complete || line.lowPence == null || line.highPence == null) return 'Not priced yet'
  // A known zero is free. An unknown amount never reaches this line.
  if (line.lowPence === 0 && line.highPence === 0 && ['tickets', 'parking', 'tolls', 'transfers', 'extras'].includes(line.key)) {
    return 'Free'
  }
  return formatPriceRange(line.lowPence, line.highPence)
}

export interface CostCalculatorProps {
  /** Shown in the heading, for example "Durdle Door". */
  title: string
  initial: CostEstimateInput
  tone?: Tone
  /** Plain words about what the starting figures cover. */
  basisNote?: string | null
  /** Saving the estimate. Receives the figures after the person has edited them. */
  onSave?: (input: CostEstimateInput, estimate: CostEstimate) => Promise<string>
  saveLabel?: string
  /** Space for the host's own actions, such as saving the experience itself. */
  actions?: ReactNode
  /** Costs nobody can price yet, for example a ferry crossing. Kept in the "not priced" list. */
  extraUnknown?: string[]
}

export default function CostCalculator({
  title,
  initial,
  tone = 'night',
  basisNote,
  onSave,
  saveLabel = 'Save this estimate',
  actions,
  extraUnknown = [],
}: CostCalculatorProps) {
  const c = TONES[tone]
  const [form, setForm] = useState<CostFormState>(() => inputToForm(initial))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const { input, errors } = useMemo(() => formToInput(form), [form])
  const estimate = useMemo(() => calculateCost(input), [input])
  const edited = form.touched.length > 0

  function update<K extends keyof CostFormState>(field: K, value: CostFormState[K]) {
    setMessage(null)
    setForm((previous) => {
      const next: CostFormState = { ...previous, [field]: value }
      if (!previous.touched.includes(field)) next.touched = [...previous.touched, field]
      const line = FIELD_LINE[field]
      if (line) next.fieldStatus = { ...previous.fieldStatus, [line]: 'manual' }
      if (field === 'miles') next.routeSource = 'manual'
      if (field === 'nights') {
        const wanted = Number(value)
        if (wanted > 0 && next.rooms.trim() === '') {
          const people = Number(next.adults || 0) + next.childAges.split(/[\s,]+/).filter(Boolean).length
          next.rooms = String(Math.max(1, Math.ceil(people / 4)))
        }
      }
      return next
    })
  }

  function reset() {
    setForm(inputToForm(initial))
    setMessage(null)
  }

  async function save() {
    if (!onSave) return
    setSaving(true)
    setMessage(null)
    try {
      setMessage(await onSave(input, estimate))
    } catch {
      setMessage("That didn't work. Try again.")
    } finally {
      setSaving(false)
    }
  }

  const car = form.transport === 'car'
  const flagged = (key: keyof CostFormState) =>
    errors[key] ? (
      <p className={`mt-1 text-xs ${c.error}`} role="alert">
        {errors[key]}
      </p>
    ) : null

  const field = (
    id: keyof CostFormState,
    label: string,
    opts: { placeholder?: string; hint?: string; inputMode?: 'decimal' | 'numeric' | 'text' } = {}
  ) => (
    <div>
      <label htmlFor={`cost-${id}`} className={`block text-sm font-medium mb-1 ${c.muted}`}>
        {label}
      </label>
      <input
        id={`cost-${id}`}
        value={String(form[id] ?? '')}
        onChange={(e) => update(id, e.target.value as CostFormState[typeof id])}
        placeholder={opts.placeholder}
        inputMode={opts.inputMode ?? 'decimal'}
        aria-invalid={errors[id] ? true : undefined}
        className={`w-full h-11 px-3 rounded-xl border text-sm ${c.input}`}
      />
      {opts.hint ? <p className={`mt-1 text-xs ${c.faint}`}>{opts.hint}</p> : null}
      {flagged(id)}
    </div>
  )

  const select = <T extends string>(
    id: keyof CostFormState,
    label: string,
    value: T,
    options: Array<[T, string]>,
    onChange: (value: T) => void
  ) => (
    <div>
      <label htmlFor={`cost-${id}`} className={`block text-sm font-medium mb-1 ${c.muted}`}>
        {label}
      </label>
      <select
        id={`cost-${id}`}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className={`w-full h-11 px-3 rounded-xl border text-sm ${c.input}`}
      >
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </div>
  )

  const missingAll = [...estimate.missing, ...extraUnknown]
  const people = estimate.partySize

  return (
    <section className={`rounded-2xl border p-4 sm:p-6 ${c.card}`} aria-labelledby="cost-heading">
      <h2 id="cost-heading" className="text-lg font-semibold">
        Cost for {title}
      </h2>
      <p className={`mt-1 text-sm ${c.muted}`}>
        {people === 1 ? 'One person' : `${people} people`}
        {input.nights > 0 ? `, ${input.nights} night${input.nights === 1 ? '' : 's'}` : ', a day out'}. Change any number
        below and the total follows.
      </p>

      {/* Total */}
      <div className={`mt-4 rounded-xl border p-4 ${c.inset}`} aria-live="polite">
        {estimate.complete && estimate.totalLowPence != null && estimate.totalHighPence != null ? (
          <>
            <p className={`text-xs uppercase tracking-wide ${c.faint}`}>Total for the group</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight" data-testid="cost-total">
              {formatPriceRange(estimate.totalLowPence, estimate.totalHighPence)}
            </p>
            {estimate.perPersonLowPence != null && estimate.perPersonHighPence != null ? (
              <p className={`mt-1 text-sm ${c.muted}`} data-testid="cost-per-person">
                About {formatPriceRange(estimate.perPersonLowPence, estimate.perPersonHighPence)} a person
              </p>
            ) : null}
            <div className="mt-3">
              <ConfidenceBadge confidence={extraUnknown.length > 0 ? 'incomplete' : estimate.confidence} tone={tone} />
            </div>
          </>
        ) : (
          <>
            <p className={`text-xs uppercase tracking-wide ${c.faint}`}>Not a full price yet</p>
            <p className="mt-1 text-xl font-semibold" data-testid="cost-total">
              We can&apos;t give a total yet
            </p>
            <p className={`mt-1 text-sm ${c.muted}`}>
              {formatGbp(estimate.knownLowPence)} is priced so far. Missing prices are not counted as free.
            </p>
            <div className="mt-3">
              <ConfidenceBadge confidence="incomplete" tone={tone} />
            </div>
          </>
        )}
        {missingAll.length > 0 ? (
          <p className={`mt-3 text-sm ${c.muted}`}>Still needed: {missingAll.join(', ')}.</p>
        ) : null}
        {extraUnknown.length > 0 && estimate.complete ? (
          <p className={`mt-1 text-xs ${c.faint}`}>This total leaves out {extraUnknown.join(', ').toLowerCase()}.</p>
        ) : null}
      </div>

      {basisNote ? <p className={`mt-3 text-sm ${c.muted}`}>{basisNote}</p> : null}

      {/* Breakdown */}
      <ul className={`mt-4 divide-y rounded-xl border ${c.divide} ${c.inset}`} aria-label="Cost breakdown">
        {estimate.lines.map((line) => (
          <li key={line.key} className="flex items-start justify-between gap-3 px-3.5 py-3 text-sm">
            <span className="min-w-0">
              <span className="font-medium">{line.label}</span>
              <span className="ml-2 align-middle">
                <PriceStatusBadge status={line.status} tone={tone} />
              </span>
              {line.note ? <span className={`block text-xs mt-0.5 ${c.faint}`}>{line.note}</span> : null}
            </span>
            <span className="font-medium whitespace-nowrap">{lineAmount(line)}</span>
          </li>
        ))}
        {extraUnknown.map((label) => (
          <li key={label} className="flex items-start justify-between gap-3 px-3.5 py-3 text-sm">
            <span>
              <span className="font-medium">{label}</span>
              <span className="ml-2 align-middle">
                <PriceStatusBadge status="unknown" tone={tone} />
              </span>
            </span>
            <span className={`whitespace-nowrap ${c.muted}`}>Not priced yet</span>
          </li>
        ))}
      </ul>

      {/* Edit */}
      <details className="mt-5 group" open>
        <summary className={`cursor-pointer text-sm font-semibold list-none flex items-center justify-between ${c.accent}`}>
          Change the numbers
          <span className={`text-xs font-normal ${c.faint}`}>{edited ? 'Edited by you' : 'Starting figures'}</span>
        </summary>

        <div className="mt-4 space-y-6">
          <fieldset>
            <legend className="text-sm font-semibold mb-2">Who is going</legend>
            <div className="grid grid-cols-2 gap-3">
              {field('adults', 'Adults', { inputMode: 'numeric' })}
              {field('childAges', "Children's ages", { placeholder: '8, 5', inputMode: 'text', hint: 'Ages only, separated by commas.' })}
              {field('freeUnderAge', 'Children free under', { placeholder: 'Age', inputMode: 'numeric' })}
              {field('adultFromAge', 'Adult price from', { placeholder: 'Age', inputMode: 'numeric' })}
              {field('nights', 'Nights away', { inputMode: 'numeric', hint: '0 for a day out.' })}
              {Number(form.nights) > 0 ? field('rooms', 'Rooms', { inputMode: 'numeric' }) : null}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold mb-2">Getting there and back</legend>
            <div className="grid grid-cols-2 gap-3">
              {select<TransportMode>(
                'transport',
                'How',
                form.transport,
                (Object.keys(TRANSPORT_LABELS) as TransportMode[]).map((m) => [m, TRANSPORT_LABELS[m]]),
                (value) => update('transport', value)
              )}
              {car ? (
                <>
                  {field('miles', 'Miles one way', {
                    hint: form.routeSource === 'estimated_road' ? 'Estimated road distance. Type your own to replace it.' : 'Your figure.',
                  })}
                  {select<FuelType>(
                    'fuelType',
                    'Fuel',
                    form.fuelType,
                    [
                      ['petrol', 'Petrol'],
                      ['diesel', 'Diesel'],
                      ['hybrid', 'Hybrid'],
                      ['ev', 'Electric'],
                      ['other', 'Other'],
                    ],
                    (value) => update('fuelType', value)
                  )}
                  {field('vehicles', 'Vehicles', { inputMode: 'numeric' })}
                  {form.fuelType === 'ev' ? (
                    <>
                      {field('kwh', 'kWh per 100 km')}
                      {field('electricityPrice', 'Electricity, £ per kWh')}
                    </>
                  ) : (
                    <>
                      {field('mpg', 'Miles per gallon', { hint: 'Imperial gallons.' })}
                      {field('fuelPrice', 'Fuel, £ per litre', { placeholder: '1.40' })}
                    </>
                  )}
                  {field('parking', 'Parking, £', { hint: 'Enter 0 if there is no charge.' })}
                  {field('tolls', 'Tolls and crossings, £', { hint: 'Leave blank to leave out.' })}
                </>
              ) : form.transport === 'walk_or_local' ? null : (
                <>
                  {field('adultFare', 'Return fare per adult, £')}
                  {field('childFare', 'Return fare per child, £')}
                </>
              )}
              {field('transfers', 'Transfers, £', { hint: 'Taxis or local buses, for the group.' })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold mb-2">Once you are there</legend>
            <div className="grid grid-cols-2 gap-3">
              {field('adultTicket', 'Adult ticket, £', { hint: 'Enter 0 for free entry.' })}
              {field('childTicket', 'Child ticket, £')}
              {select<FoodMode>(
                'foodMode',
                'Food',
                form.foodMode,
                [
                  ['allowance', 'Per person, per day'],
                  ['group_total', 'One amount for the group'],
                  ['skip', 'Leave food out'],
                ],
                (value) => update('foodMode', value)
              )}
              {form.foodMode === 'allowance'
                ? field('foodAllowance', 'Food per person per day, £')
                : form.foodMode === 'group_total'
                  ? field('foodGroup', 'Food for the group, £')
                  : null}
              {Number(form.nights) > 0 ? field('stayPerNight', 'Room per night, £', { hint: 'Price for one room.' }) : null}
              {field('extras', 'Anything else, £', { hint: 'Souvenirs, rides, treats.' })}
            </div>
          </fieldset>
        </div>
      </details>

      {/* Assumptions */}
      <details className="mt-5">
        <summary className={`cursor-pointer text-sm ${c.muted}`}>How this is worked out</summary>
        <ul className={`mt-2 list-disc pl-5 text-xs space-y-1 ${c.muted}`}>
          {estimate.assumptions.map((item) => (
            <li key={item}>{item}</li>
          ))}
          <li>Estimated figures show a range. They are not live prices. Check the official site before you book.</li>
        </ul>
      </details>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {onSave ? (
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className={`h-11 px-5 rounded-full text-sm font-medium transition disabled:opacity-50 ${c.button}`}
          >
            {saving ? 'Saving…' : saveLabel}
          </button>
        ) : null}
        {actions}
        {edited ? (
          <button
            type="button"
            onClick={reset}
            className={`h-11 px-4 rounded-full border text-sm font-medium transition ${c.buttonQuiet}`}
          >
            Back to starting figures
          </button>
        ) : null}
      </div>
      {message ? (
        <p className={`mt-3 text-sm ${c.muted}`} role="status">
          {message}
        </p>
      ) : null}
    </section>
  )
}
