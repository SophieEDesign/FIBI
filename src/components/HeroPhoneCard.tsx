import Link from 'next/link'
import { formatPriceRange } from '@/lib/costing/currency'
import { priceItem } from '@/lib/discover/afford'
import { getCatalogueItem } from '@/lib/discover/catalogue'
import { CATEGORY_LABELS } from '@/lib/discover/types'

const EASTLEIGH = { lat: 50.9697, lng: -1.3504 }
const EXAMPLE_BUDGET_PENCE = 10_000

function driveTime(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const mins = Math.round(minutes % 60)
  if (hours === 0) return `${mins} min by car`
  return mins === 0 ? `${hours} hr by car` : `${hours} hr ${mins} min by car`
}

/**
 * The phone in the homepage hero. A real calculation from the same engine as the
 * calculator, for one example family, and labelled as an example.
 */
export default function HeroPhoneCard() {
  const item = getCatalogueItem('durdle-door')
  if (!item) return null

  const result = priceItem(item, {
    origin: EASTLEIGH,
    originLabel: 'Eastleigh',
    adults: 2,
    childAges: [8, 5],
    budgetPence: EXAMPLE_BUDGET_PENCE,
    categories: [],
    stay: 'any',
    maxMiles: null,
    maxMinutes: null,
    month: null,
  })
  const e = result.best.estimate
  const lines = e.lines.filter((l) => !l.optional)
  const hasTotal = e.totalLowPence != null && e.totalHighPence != null
  const fitsBudget = hasTotal && (e.totalHighPence as number) <= EXAMPLE_BUDGET_PENCE
  const minutes = result.distance?.driveMinutes

  return (
    <div className="relative mx-auto flex w-full max-w-[320px] justify-center py-2 sm:py-6" aria-label="Example of a priced day out">
      <div className="w-full rounded-[36px] sm:rounded-[44px] border border-night-600 bg-night-800 p-2.5 sm:p-3 shadow-[0_40px_80px_rgba(0,0,0,0.45)]">
        <div className="overflow-hidden rounded-[28px] sm:rounded-[34px] bg-night-900">
          <div
            className="relative flex h-[140px] sm:h-[190px] items-center justify-center bg-gradient-to-br from-sky-400 via-orchid-400 to-gold-400"
            aria-hidden
          >
            <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-night-950/60 px-2.5 py-1 text-xs text-mist">
              <span className="h-[7px] w-[7px] rounded-full bg-orchid-400" />
              Saved from Instagram
            </span>
            <svg className="h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
          </div>

          <div className="flex flex-col gap-3 p-[18px]">
            <div>
              <p className="text-lg font-semibold leading-snug">{item.title}</p>
              <p className="text-[13px] text-mist-muted">
                {item.where} · {item.nights === 0 ? 'Day trip' : CATEGORY_LABELS[item.category]}
                {item.adultTicketPence === 0 ? ' · Free to enter' : ''}
              </p>
            </div>

            <div className="flex flex-col gap-2 rounded-2xl bg-night-800 px-3.5 py-3 text-[13px]">
              <p className="text-mist-muted">Example from Eastleigh · 2 adults, 2 children</p>
              {lines.map((line) => (
                <div key={line.key} className="flex justify-between gap-3">
                  <span>{line.label}</span>
                  <span className="whitespace-nowrap">
                    {line.lowPence != null && line.highPence != null ? formatPriceRange(line.lowPence, line.highPence) : 'Not priced yet'}
                  </span>
                </div>
              ))}
              {hasTotal ? (
                <>
                  <div className="h-px bg-night-700" />
                  <div className="flex items-baseline justify-between">
                    <span className="font-semibold">Total</span>
                    <span className="text-xl font-semibold">
                      {formatPriceRange(e.totalLowPence as number, e.totalHighPence as number)}
                    </span>
                  </div>
                </>
              ) : null}
            </div>

            <Link
              href={`/discover/${item.id}`}
              className="inline-flex h-11 w-full items-center justify-center rounded-full bg-sky-400 text-[15px] font-medium text-night-950 transition hover:bg-sky-300 active:scale-[0.985]"
            >
              Plan this day
            </Link>
          </div>
        </div>
      </div>

      {fitsBudget ? (
        <div className="absolute right-0 top-[46%] hidden items-center gap-2 rounded-2xl border border-night-600 bg-night-800 px-3.5 py-2.5 text-[13px] shadow-[0_16px_40px_rgba(0,0,0,0.4)] sm:flex lg:right-[4%]">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="#7BD6AA" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="10" />
            <path d="m9 12 2 2 4-4" />
          </svg>
          Fits a £100 budget
        </div>
      ) : null}
      {minutes != null ? (
        <div className="absolute left-0 top-[18%] hidden items-center gap-2 rounded-2xl border border-night-600 bg-night-800 px-3.5 py-2.5 text-[13px] shadow-[0_16px_40px_rgba(0,0,0,0.4)] sm:flex lg:left-[2%]">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="#8FD5FB" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="10" />
            <path d="M12 6v6l4 2" />
          </svg>
          {driveTime(minutes)}
        </div>
      ) : null}
    </div>
  )
}
