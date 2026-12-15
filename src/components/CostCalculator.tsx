'use client'

import { useMemo, useRef, useState, type ReactNode } from 'react'
import { calculateCost } from '@/lib/costing/calculate'
import { formatGbp, formatPriceRange } from '@/lib/costing/currency'
import { formToInput, inputToForm, type CostFormState } from '@/lib/costing/form'
import type { CostEstimate, CostEstimateInput, FoodMode, FuelType, LineKey, TransportMode } from '@/lib/costing/types'
import { ConfidenceBadge, PriceStatusDot, type Tone } from '@/components/PriceStatusBadge'

/** Form control to focus when someone taps an incomplete price line. */
const LINE_FOCUS: Partial<Record<LineKey, string>> = {
  travel: 'cost-miles-value',
  parking: 'cost-parking',
  tolls: 'cost-tolls',
  tickets: 'cost-adultTicket',
  food: 'cost-foodAllowance',
  accommodation: 'cost-stayPerNight',
  extras: 'cost-extras',
  transfers: 'cost-transfers',
}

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
    chip: 'border-night-600 text-mist-muted hover:border-sky-400/60 hover:text-mist',
    chipActive: 'border-sky-400 bg-sky-400/15 text-sky-300',
    stepBtn: 'border-night-600 text-mist hover:bg-night-700 disabled:opacity-40',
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
    chip: 'border-gray-300 text-gray-500 hover:border-sky-400 hover:text-gray-800',
    chipActive: 'border-sky-500 bg-sky-50 text-sky-800',
    stepBtn: 'border-gray-300 text-gray-800 hover:bg-gray-50 disabled:opacity-40',
    error: 'text-red-700',
    accent: 'text-sky-700',
  },
} as const

type ToneClasses = (typeof TONES)[Tone]

const TRANSPORT_LABELS: Record<TransportMode, string> = {
  car: 'Car',
  train: 'Train',
  coach: 'Coach',
  flight: 'Flight',
  ferry: 'Ferry',
  walk_or_local: 'Walk',
}

const TRANSPORT_MODES = Object.keys(TRANSPORT_LABELS) as TransportMode[]

const FUEL_OPTIONS: Array<{ value: FuelType; label: string }> = [
  { value: 'petrol', label: 'Petrol' },
  { value: 'diesel', label: 'Diesel' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'ev', label: 'Electric' },
  { value: 'other', label: 'Other' },
]

const FOOD_OPTIONS: Array<{ value: FoodMode; label: string }> = [
  { value: 'allowance', label: 'Per person' },
  { value: 'group_total', label: 'Group total' },
  { value: 'skip', label: 'Skip' },
]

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

function IconSvg({
  className = 'h-4 w-4',
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  )
}

/** Small stroke icons for travel mode — shared with ExperienceCostPanel. */
export function TransportModeIcon({ mode, className = 'h-4 w-4' }: { mode: TransportMode; className?: string }) {
  switch (mode) {
    case 'car':
      return (
        <IconSvg className={className}>
          <path d="M5 17h14v-5l-1.5-4.5A2 2 0 0 0 15.6 6H8.4a2 2 0 0 0-1.9 1.5L5 12v5Z" />
          <path d="M5 17H3v-2M21 17h2v-2" />
          <circle cx="7.5" cy="17" r="1.5" />
          <circle cx="16.5" cy="17" r="1.5" />
        </IconSvg>
      )
    case 'train':
      return (
        <IconSvg className={className}>
          <rect x="6" y="3" width="12" height="14" rx="2" />
          <path d="M6 11h12M10 17l-2 3M14 17l2 3M9 7h6" />
        </IconSvg>
      )
    case 'coach':
      return (
        <IconSvg className={className}>
          <rect x="3" y="6" width="18" height="10" rx="2" />
          <path d="M3 12h18M7 16v2M17 16v2M7 9h3M14 9h3" />
        </IconSvg>
      )
    case 'flight':
      return (
        <IconSvg className={className}>
          <path d="M10.5 19.5 13 13l7-1.5-7-1.5L10.5 4 9 10.5 3 12l6 1.5L10.5 19.5Z" />
        </IconSvg>
      )
    case 'ferry':
      return (
        <IconSvg className={className}>
          <path d="M3 17c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0" />
          <path d="M5 17 7 9h10l2 8M9 9V6h6v3" />
        </IconSvg>
      )
    case 'walk_or_local':
      return (
        <IconSvg className={className}>
          <circle cx="12" cy="5" r="2" />
          <path d="M12 7v5M12 12l-3 6M12 12l3 6M9 10h6" />
        </IconSvg>
      )
  }
}

function FuelIcon({ type, className = 'h-4 w-4' }: { type: FuelType; className?: string }) {
  switch (type) {
    case 'ev':
      return (
        <IconSvg className={className}>
          <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
        </IconSvg>
      )
    case 'hybrid':
      return (
        <IconSvg className={className}>
          <path d="M12 3v4M12 17v4M5 12H3M21 12h-2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4" />
          <circle cx="12" cy="12" r="3" />
        </IconSvg>
      )
    case 'diesel':
      return (
        <IconSvg className={className}>
          <path d="M7 7h7a3 3 0 0 1 3 3v9H7V7Z" />
          <path d="M17 11h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2M10 7V4" />
        </IconSvg>
      )
    case 'other':
      return (
        <IconSvg className={className}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v4l2.5 2.5" />
        </IconSvg>
      )
    default:
      return (
        <IconSvg className={className}>
          <path d="M12 3c-2 4-5 6.5-5 10a5 5 0 0 0 10 0c0-3.5-3-6-5-10Z" />
        </IconSvg>
      )
  }
}

function FoodIcon({ mode, className = 'h-4 w-4' }: { mode: FoodMode; className?: string }) {
  switch (mode) {
    case 'allowance':
      return (
        <IconSvg className={className}>
          <circle cx="12" cy="8" r="3" />
          <path d="M5 20c1.5-3.5 4-5 7-5s5.5 1.5 7 5" />
        </IconSvg>
      )
    case 'group_total':
      return (
        <IconSvg className={className}>
          <circle cx="9" cy="8" r="2.5" />
          <circle cx="16" cy="9" r="2" />
          <path d="M3.5 19c1-3 3-4.5 5.5-4.5S13 16 14 19M13 14.5c1.2-.4 2.5-.4 3.8.2 1.5.8 2.4 2.2 2.7 4.3" />
        </IconSvg>
      )
    case 'skip':
      return (
        <IconSvg className={className}>
          <circle cx="12" cy="12" r="8" />
          <path d="m7 7 10 10" />
        </IconSvg>
      )
  }
}

function SectionIcon({ name }: { name: 'who' | 'travel' | 'there' }) {
  if (name === 'who') {
    return (
      <IconSvg className="h-4 w-4">
        <circle cx="9" cy="8" r="2.5" />
        <circle cx="16" cy="9" r="2" />
        <path d="M3.5 19c1-3 3-4.5 5.5-4.5S13 16 14 19M13 14.5c1.2-.4 2.5-.4 3.8.2 1.5.8 2.4 2.2 2.7 4.3" />
      </IconSvg>
    )
  }
  if (name === 'travel') {
    return (
      <IconSvg className="h-4 w-4">
        <path d="M4 12h12M12 8l4 4-4 4" />
        <path d="M4 7v10" />
      </IconSvg>
    )
  }
  return (
    <IconSvg className="h-4 w-4">
      <path d="M4 11 12 4l8 7" />
      <path d="M6 10v9h12v-9" />
    </IconSvg>
  )
}

function CountControl({
  id,
  label,
  value,
  min,
  max,
  display,
  onChange,
  c,
}: {
  id: string
  label: string
  value: number
  min: number
  max: number
  display?: string
  onChange: (next: number) => void
  c: ToneClasses
}) {
  return (
    <div className={`rounded-xl border p-3 ${c.inset}`}>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className={`text-sm font-medium ${c.muted}`}>
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label={`Decrease ${label}`}
            disabled={value <= min}
            onClick={() => onChange(Math.max(min, value - 1))}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border text-lg leading-none transition ${c.stepBtn}`}
          >
            −
          </button>
          {display ? (
            <span className="min-w-[2.75rem] text-center text-base font-semibold tabular-nums" aria-live="polite">
              {display}
            </span>
          ) : (
            <input
              id={`${id}-value`}
              type="number"
              min={min}
              max={max}
              value={value}
              onChange={(e) => {
                const raw = Number(e.target.value)
                if (!Number.isFinite(raw)) return
                onChange(Math.min(max, Math.max(min, Math.round(raw))))
              }}
              className={`h-8 w-14 rounded-lg border text-center text-base font-semibold tabular-nums ${c.input}`}
              aria-label={label}
            />
          )}
          <button
            type="button"
            aria-label={`Increase ${label}`}
            disabled={value >= max}
            onClick={() => onChange(Math.min(max, value + 1))}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border text-lg leading-none transition ${c.stepBtn}`}
          >
            +
          </button>
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="cost-slider mt-3"
        aria-label={`${label} slider`}
      />
    </div>
  )
}

function MoneyField({
  id,
  label,
  value,
  placeholder,
  onChange,
  error,
  c,
}: {
  id: string
  label: string
  value: string
  placeholder?: string
  onChange: (value: string) => void
  error?: string
  c: ToneClasses
}) {
  return (
    <div>
      <label htmlFor={id} className={`block text-sm font-medium mb-1 ${c.muted}`}>
        {label}
      </label>
      <div className="relative">
        <span className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm ${c.faint}`}>£</span>
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          inputMode="decimal"
          aria-invalid={error ? true : undefined}
          className={`w-full h-11 pl-7 pr-3 rounded-xl border text-sm ${c.input}`}
        />
      </div>
      {error ? (
        <p className={`mt-1 text-xs ${c.error}`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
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
  const adjustRef = useRef<HTMLDetailsElement>(null)

  const { input, errors } = useMemo(() => formToInput(form), [form])
  const estimate = useMemo(() => calculateCost(input), [input])
  const edited = form.touched.length > 0
  // Incomplete estimates need figures — open Adjust so it does not feel locked.
  const [adjustOpen, setAdjustOpen] = useState(() => !calculateCost(initial).complete)

  function openAdjust(lineKey?: LineKey) {
    setAdjustOpen(true)
    const details = adjustRef.current
    if (details) details.open = true

    let focusId = lineKey ? LINE_FOCUS[lineKey] : undefined
    if (lineKey === 'travel' && form.transport !== 'car' && form.transport !== 'walk_or_local') {
      focusId = 'cost-adultFare'
    }
    if (lineKey === 'food' && form.foodMode === 'group_total') focusId = 'cost-foodGroup'
    if (lineKey === 'food' && form.foodMode === 'skip') focusId = undefined

    requestAnimationFrame(() => {
      details?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      if (lineKey === 'tolls' || lineKey === 'transfers') {
        const more = details?.querySelector('details')
        if (more) more.open = true
      }
      if (!focusId) return
      const el = document.getElementById(focusId)
      if (el instanceof HTMLElement) el.focus()
    })
  }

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

  function updateCount(field: 'adults' | 'nights' | 'rooms' | 'vehicles', next: number) {
    update(field, String(next))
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
  const adults = Math.min(12, Math.max(0, Number(form.adults) || 0))
  const nights = Math.min(14, Math.max(0, Number(form.nights) || 0))
  const rooms = Math.min(8, Math.max(1, Number(form.rooms) || 1))
  const vehicles = Math.min(4, Math.max(1, Number(form.vehicles) || 1))
  const miles = Math.min(400, Math.max(0, Number(form.miles) || 0))

  const flagged = (key: keyof CostFormState) =>
    errors[key] ? (
      <p className={`mt-1 text-xs ${c.error}`} role="alert">
        {errors[key]}
      </p>
    ) : null

  const textField = (
    id: keyof CostFormState,
    label: string,
    opts: { placeholder?: string; inputMode?: 'decimal' | 'numeric' | 'text' } = {}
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
      {flagged(id)}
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
        {input.nights > 0 ? `, ${input.nights} night${input.nights === 1 ? '' : 's'}` : ', a day out'}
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
            <p className={`text-xs uppercase tracking-wide ${c.faint}`}>Incomplete</p>
            <p className="mt-1 text-xl font-semibold" data-testid="cost-total">
              No total yet
            </p>
            <p className={`mt-1 text-sm ${c.muted}`}>
              {formatGbp(estimate.knownLowPence)} priced so far. Gaps are not free.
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

      {/* Breakdown — compact rows; notes live in tooltips */}
      <ul className={`mt-4 divide-y rounded-xl border ${c.divide} ${c.inset}`} aria-label="Cost breakdown">
        {estimate.lines.map((line) => {
          const needsFigures = !line.complete || (line.optional && line.lowPence == null)
          const amount = lineAmount(line)
          const tip = line.note || undefined
          const rowClass = 'flex w-full items-center justify-between gap-3 px-3.5 py-2 text-sm'
          const label = (
            <span className="min-w-0 flex items-center gap-2 truncate">
              <PriceStatusDot status={line.status} tone={tone} />
              <span className="font-medium truncate">{line.label}</span>
            </span>
          )
          return (
            <li key={line.key}>
              {needsFigures ? (
                <button
                  type="button"
                  onClick={() => openAdjust(line.key)}
                  title={tip}
                  aria-label={tip ? `${line.label}: ${amount}. ${tip}` : `${line.label}: ${amount}`}
                  className={`${rowClass} text-left transition ${
                    tone === 'night' ? 'hover:bg-night-800/80' : 'hover:bg-gray-100/80'
                  }`}
                >
                  {label}
                  <span className={`shrink-0 font-medium whitespace-nowrap ${c.muted}`}>{amount}</span>
                </button>
              ) : (
                <div className={rowClass} title={tip}>
                  {label}
                  <span className="shrink-0 font-medium whitespace-nowrap">{amount}</span>
                </div>
              )}
            </li>
          )
        })}
        {extraUnknown.map((label) => (
          <li key={label} className="flex items-center justify-between gap-3 px-3.5 py-2 text-sm">
            <span className="flex items-center gap-2 truncate">
              <PriceStatusDot status="unknown" tone={tone} />
              <span className="font-medium truncate">{label}</span>
            </span>
            <span className={`shrink-0 whitespace-nowrap ${c.muted}`}>Not priced yet</span>
          </li>
        ))}
      </ul>

      {/* Edit — open when figures are still needed */}
      <details
        ref={adjustRef}
        className="mt-5 group"
        open={adjustOpen}
        onToggle={(event) => setAdjustOpen(event.currentTarget.open)}
      >
        <summary
          className={`cursor-pointer list-none flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-sm font-semibold ${c.inset} ${c.accent}`}
        >
          <span className="flex items-center gap-2">
            <span aria-hidden className={`transition-transform ${adjustOpen ? 'rotate-90' : ''}`}>
              ▸
            </span>
            {estimate.complete ? 'Adjust figures' : 'Add your figures'}
          </span>
          <span className={`text-xs font-normal ${c.faint}`}>{edited ? 'Edited by you' : 'Starting figures'}</span>
        </summary>

        <div className="mt-4 space-y-6">
          <fieldset>
            <legend className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <span className={c.accent}>
                <SectionIcon name="who" />
              </span>
              Who is going
            </legend>
            <div className="space-y-3">
              <CountControl
                id="cost-adults"
                label="Adults"
                value={adults}
                min={0}
                max={12}
                onChange={(n) => updateCount('adults', n)}
                c={c}
              />
              <div>
                <label htmlFor="cost-childAges" className={`block text-sm font-medium mb-1 ${c.muted}`}>
                  Children&apos;s ages
                </label>
                <input
                  id="cost-childAges"
                  value={form.childAges}
                  onChange={(e) => update('childAges', e.target.value)}
                  placeholder="8, 5"
                  inputMode="text"
                  aria-invalid={errors.childAges ? true : undefined}
                  className={`w-full h-11 px-3 rounded-xl border text-sm ${c.input}`}
                />
                {flagged('childAges')}
              </div>
              <CountControl
                id="cost-nights"
                label="Nights away"
                value={nights}
                min={0}
                max={14}
                display={nights === 0 ? 'Day out' : undefined}
                onChange={(n) => updateCount('nights', n)}
                c={c}
              />
              {nights > 0 ? (
                <CountControl
                  id="cost-rooms"
                  label="Rooms"
                  value={rooms}
                  min={1}
                  max={8}
                  onChange={(n) => updateCount('rooms', n)}
                  c={c}
                />
              ) : null}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <span className={c.accent}>
                <SectionIcon name="travel" />
              </span>
              Getting there and back
            </legend>
            <div className="space-y-4">
              <div>
                <p className={`mb-2 text-sm font-medium ${c.muted}`} id="cost-transport-label">
                  How
                </p>
                <div role="radiogroup" aria-labelledby="cost-transport-label" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {TRANSPORT_MODES.map((mode) => {
                    const selected = form.transport === mode
                    return (
                      <button
                        key={mode}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => update('transport', mode)}
                        className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-medium transition ${
                          selected ? c.chipActive : c.chip
                        }`}
                      >
                        <TransportModeIcon mode={mode} className="h-[18px] w-[18px]" />
                        {TRANSPORT_LABELS[mode]}
                      </button>
                    )
                  })}
                </div>
              </div>

              {car ? (
                <div className="space-y-3">
                  <CountControl
                    id="cost-miles"
                    label="Miles one way"
                    value={miles}
                    min={0}
                    max={400}
                    onChange={(n) => update('miles', String(n))}
                    c={c}
                  />
                  <div>
                    <p className={`mb-2 text-sm font-medium ${c.muted}`} id="cost-fuel-label">
                      Fuel
                    </p>
                    <div role="radiogroup" aria-labelledby="cost-fuel-label" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {FUEL_OPTIONS.map((option) => {
                        const selected = form.fuelType === option.value
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => update('fuelType', option.value)}
                            className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-medium transition ${
                              selected ? c.chipActive : c.chip
                            }`}
                          >
                            <FuelIcon type={option.value} className="h-[18px] w-[18px]" />
                            {option.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  <CountControl
                    id="cost-vehicles"
                    label="Vehicles"
                    value={vehicles}
                    min={1}
                    max={4}
                    onChange={(n) => updateCount('vehicles', n)}
                    c={c}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    {form.fuelType === 'ev' ? (
                      <>
                        {textField('kwh', 'kWh per 100 km')}
                        <MoneyField
                          id="cost-electricityPrice"
                          label="Electricity / kWh"
                          value={form.electricityPrice}
                          placeholder="0.30"
                          onChange={(v) => update('electricityPrice', v)}
                          error={errors.electricityPrice}
                          c={c}
                        />
                      </>
                    ) : (
                      <>
                        {textField('mpg', 'Miles per gallon')}
                        <MoneyField
                          id="cost-fuelPrice"
                          label="Fuel / litre"
                          value={form.fuelPrice}
                          placeholder="1.40"
                          onChange={(v) => update('fuelPrice', v)}
                          error={errors.fuelPrice}
                          c={c}
                        />
                      </>
                    )}
                    <MoneyField
                      id="cost-parking"
                      label="Parking"
                      value={form.parking}
                      placeholder="0"
                      onChange={(v) => update('parking', v)}
                      error={errors.parking}
                      c={c}
                    />
                  </div>
                </div>
              ) : form.transport === 'walk_or_local' ? null : (
                <div className="grid grid-cols-2 gap-3">
                  <MoneyField
                    id="cost-adultFare"
                    label="Adult return"
                    value={form.adultFare}
                    onChange={(v) => update('adultFare', v)}
                    error={errors.adultFare}
                    c={c}
                  />
                  <MoneyField
                    id="cost-childFare"
                    label="Child return"
                    value={form.childFare}
                    onChange={(v) => update('childFare', v)}
                    error={errors.childFare}
                    c={c}
                  />
                </div>
              )}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <span className={c.accent}>
                <SectionIcon name="there" />
              </span>
              Once you are there
            </legend>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <MoneyField
                  id="cost-adultTicket"
                  label="Adult ticket"
                  value={form.adultTicket}
                  placeholder="0"
                  onChange={(v) => update('adultTicket', v)}
                  error={errors.adultTicket}
                  c={c}
                />
                <MoneyField
                  id="cost-childTicket"
                  label="Child ticket"
                  value={form.childTicket}
                  onChange={(v) => update('childTicket', v)}
                  error={errors.childTicket}
                  c={c}
                />
              </div>

              <div>
                <p className={`mb-2 text-sm font-medium ${c.muted}`} id="cost-food-label">
                  Food
                </p>
                <div role="radiogroup" aria-labelledby="cost-food-label" className="grid grid-cols-3 gap-2">
                  {FOOD_OPTIONS.map((option) => {
                    const selected = form.foodMode === option.value
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => update('foodMode', option.value)}
                        className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-medium transition ${
                          selected ? c.chipActive : c.chip
                        }`}
                      >
                        <FoodIcon mode={option.value} className="h-[18px] w-[18px]" />
                        {option.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {form.foodMode === 'allowance' ? (
                <MoneyField
                  id="cost-foodAllowance"
                  label="Food per person / day"
                  value={form.foodAllowance}
                  placeholder="15"
                  onChange={(v) => update('foodAllowance', v)}
                  error={errors.foodAllowance}
                  c={c}
                />
              ) : null}
              {form.foodMode === 'group_total' ? (
                <MoneyField
                  id="cost-foodGroup"
                  label="Food for the group"
                  value={form.foodGroup}
                  onChange={(v) => update('foodGroup', v)}
                  error={errors.foodGroup}
                  c={c}
                />
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                {nights > 0 ? (
                  <MoneyField
                    id="cost-stayPerNight"
                    label="Room / night"
                    value={form.stayPerNight}
                    onChange={(v) => update('stayPerNight', v)}
                    error={errors.stayPerNight}
                    c={c}
                  />
                ) : null}
                <MoneyField
                  id="cost-extras"
                  label="Anything else"
                  value={form.extras}
                  onChange={(v) => update('extras', v)}
                  error={errors.extras}
                  c={c}
                />
              </div>
            </div>
          </fieldset>

          <details>
            <summary className={`cursor-pointer text-sm ${c.muted}`}>More details</summary>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {textField('freeUnderAge', 'Children free under', { placeholder: 'Age', inputMode: 'numeric' })}
              {textField('adultFromAge', 'Adult price from', { placeholder: 'Age', inputMode: 'numeric' })}
              {car ? (
                <MoneyField
                  id="cost-tolls"
                  label="Tolls"
                  value={form.tolls}
                  onChange={(v) => update('tolls', v)}
                  error={errors.tolls}
                  c={c}
                />
              ) : null}
              <MoneyField
                id="cost-transfers"
                label="Transfers"
                value={form.transfers}
                onChange={(v) => update('transfers', v)}
                error={errors.transfers}
                c={c}
              />
            </div>
          </details>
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
