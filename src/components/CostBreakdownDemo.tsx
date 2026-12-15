import { formatPriceRange } from '@/lib/costing/currency'
import { priceItem } from '@/lib/discover/afford'
import { getCatalogueItem } from '@/lib/discover/catalogue'
import { ConfidenceBadge, PriceStatusBadge } from '@/components/PriceStatusBadge'

const EASTLEIGH = { lat: 50.9697, lng: -1.3504 }

/**
 * A real calculation, not a mock-up. It runs the same engine as the calculator
 * for one example family, and says so.
 */
export default function CostBreakdownDemo() {
  const item = getCatalogueItem('longleat')!
  const result = priceItem(item, {
    origin: EASTLEIGH,
    originLabel: 'Eastleigh',
    originSource: 'typed',
    adults: 1,
    childAges: [8, 5],
    budgetPence: null,
    categories: [],
    stay: 'any',
    maxMiles: null,
    maxMinutes: null,
    month: null,
  })
  const e = result.best.estimate

  return (
    <div className="rounded-2xl border border-night-700 bg-night-800 p-5 sm:p-6 shadow-soft-lg text-left">
      <p className="text-xs uppercase tracking-wide text-mist-faint">Your personalised experience estimate</p>
      <h3 className="mt-1 text-lg font-semibold">{item.title}</h3>
      <p className="text-sm text-mist-muted">1 adult, 2 children (8 and 5) · day trip by car</p>

      <ul className="mt-4 divide-y divide-night-700 rounded-xl border border-night-700 bg-night-900" aria-label="Example cost breakdown">
        {e.lines
          .filter((l) => !l.optional)
          .map((line) => (
            <li key={line.key} className="flex items-center justify-between gap-3 px-3.5 py-3 text-sm">
              <span className="min-w-0">
                <span className="font-medium">{line.label}</span>
                <span className="ml-2 align-middle">
                  <PriceStatusBadge status={line.status} />
                </span>
              </span>
              <span className="font-medium whitespace-nowrap">
                {line.lowPence != null && line.highPence != null ? formatPriceRange(line.lowPence, line.highPence) : 'Not priced yet'}
              </span>
            </li>
          ))}
      </ul>

      {e.totalLowPence != null && e.totalHighPence != null ? (
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-mist-faint">Total for the family</p>
            <p className="text-3xl font-semibold tracking-tight">{formatPriceRange(e.totalLowPence, e.totalHighPence)}</p>
            {e.perPersonLowPence != null && e.perPersonHighPence != null ? (
              <p className="text-sm text-mist-muted">About {formatPriceRange(e.perPersonLowPence, e.perPersonHighPence)} a person</p>
            ) : null}
          </div>
          <ConfidenceBadge confidence={e.confidence} />
        </div>
      ) : null}

      <p className="mt-4 text-xs text-mist-faint">
        Estimated figures show a range. A price nobody has supplied says &ldquo;not priced yet&rdquo;. It is never counted as
        free.
      </p>
    </div>
  )
}
