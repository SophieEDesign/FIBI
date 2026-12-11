import type { Confidence, PriceStatus } from '@/lib/costing/types'

export type Tone = 'night' | 'app'

const LABELS: Record<PriceStatus, string> = {
  calculated: 'Calculated',
  estimated: 'Estimated',
  live: 'Live price',
  manual: 'Your figure',
  unknown: 'Not priced yet',
}

const NIGHT: Record<PriceStatus, string> = {
  calculated: 'bg-sky-400/15 text-sky-300 border-sky-400/30',
  estimated: 'bg-amber-300/10 text-amber-200 border-amber-300/30',
  live: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/30',
  manual: 'bg-night-700 text-mist border-night-600',
  unknown: 'bg-transparent text-mist-muted border-dashed border-night-600',
}

const APP: Record<PriceStatus, string> = {
  calculated: 'bg-sky-50 text-sky-800 border-sky-200',
  estimated: 'bg-amber-50 text-amber-800 border-amber-200',
  live: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  manual: 'bg-gray-100 text-gray-800 border-gray-200',
  unknown: 'bg-transparent text-gray-500 border-dashed border-gray-300',
}

const DOT_NIGHT: Record<PriceStatus, string> = {
  calculated: 'bg-sky-400',
  estimated: 'bg-amber-300',
  live: 'bg-emerald-400',
  manual: 'bg-mist-muted',
  unknown: 'bg-transparent border border-dashed border-night-600',
}

const DOT_APP: Record<PriceStatus, string> = {
  calculated: 'bg-sky-500',
  estimated: 'bg-amber-500',
  live: 'bg-emerald-500',
  manual: 'bg-gray-500',
  unknown: 'bg-transparent border border-dashed border-gray-400',
}

export function statusLabel(status: PriceStatus): string {
  return LABELS[status]
}

export function PriceStatusBadge({ status, tone = 'night' }: { status: PriceStatus; tone?: Tone }) {
  const classes = (tone === 'night' ? NIGHT : APP)[status]
  return (
    <span
      className={`inline-flex items-center h-5 px-2 rounded-full border text-[11px] font-medium leading-none whitespace-nowrap ${classes}`}
    >
      {LABELS[status]}
    </span>
  )
}

/** Compact status marker for dense lists — colour only, label for screen readers. */
export function PriceStatusDot({ status, tone = 'night' }: { status: PriceStatus; tone?: Tone }) {
  const classes = (tone === 'night' ? DOT_NIGHT : DOT_APP)[status]
  return (
    <span
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${classes}`}
      aria-label={LABELS[status]}
      title={LABELS[status]}
    />
  )
}

const CONFIDENCE_LABEL: Record<Confidence, string> = {
  exact: 'Your figures',
  estimated: 'Estimate',
  incomplete: 'Incomplete',
}

export function confidenceLabel(confidence: Confidence): string {
  return CONFIDENCE_LABEL[confidence]
}

export function ConfidenceBadge({ confidence, tone = 'night' }: { confidence: Confidence; tone?: Tone }) {
  const status: PriceStatus =
    confidence === 'exact' ? 'calculated' : confidence === 'estimated' ? 'estimated' : 'unknown'
  const classes = (tone === 'night' ? NIGHT : APP)[status]
  return (
    <span
      className={`inline-flex items-center h-5 px-2 rounded-full border text-[11px] font-medium leading-none whitespace-nowrap ${classes}`}
    >
      {CONFIDENCE_LABEL[confidence]}
    </span>
  )
}
