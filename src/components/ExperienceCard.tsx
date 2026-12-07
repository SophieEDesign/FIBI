import Link from 'next/link'
import { formatDuration } from '@/lib/costing/distance'
import { formatGbp, formatPriceRange } from '@/lib/costing/currency'
import { CATEGORY_LABELS, type CatalogueItem, type DiscoverResult, type Verdict } from '@/lib/discover/types'
import { ConfidenceBadge } from '@/components/PriceStatusBadge'
import SaveExperienceButton from '@/components/SaveExperienceButton'

const TILE: Record<string, string> = {
  day_out: 'from-sky-500/40 to-night-800',
  attraction: 'from-orchid-500/40 to-night-800',
  restaurant: 'from-gold-500/35 to-night-800',
  activity: 'from-sky-400/40 to-night-700',
  event: 'from-orchid-400/40 to-night-700',
  festival: 'from-orchid-500/45 to-night-800',
  concert: 'from-orchid-600/50 to-night-800',
  sport: 'from-sky-600/45 to-night-800',
  weekend_break: 'from-sky-400/35 to-night-700',
  holiday: 'from-gold-400/35 to-night-700',
  experience: 'from-sky-500/35 to-night-700',
}

export function describeSchedule(item: CatalogueItem): string {
  if (item.schedule.type === 'permanent') return 'Any day'
  if (item.schedule.type === 'recurring') return item.schedule.note
  return item.schedule.end ? `${item.schedule.start} to ${item.schedule.end}` : item.schedule.start
}

const VERDICT_COPY: Record<Verdict, { text: string; classes: string } | null> = {
  fits: { text: 'Within your budget', classes: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/30' },
  borderline: { text: 'Close to your budget', classes: 'bg-amber-300/10 text-amber-200 border-amber-300/30' },
  over: { text: 'Over your budget', classes: 'bg-night-700 text-mist-muted border-night-600' },
  might_fit: { text: 'Price missing, so we can’t say yet', classes: 'bg-transparent text-mist-muted border-dashed border-night-600' },
  no_budget: null,
}

export function VerdictChip({ verdict }: { verdict: Verdict }) {
  const copy = VERDICT_COPY[verdict]
  if (!copy) return null
  return (
    <span className={`inline-flex items-center h-6 px-2.5 rounded-full border text-xs font-medium ${copy.classes}`}>
      {copy.text}
    </span>
  )
}

const MODE_LABEL: Record<string, string> = {
  car: 'by car',
  train: 'by train',
  coach: 'by coach',
  flight: 'by air',
  ferry: 'by ferry',
  walk_or_local: 'on foot or local transport',
}

export default function ExperienceCard({
  result,
  detailHref,
  hasOrigin,
}: {
  result: DiscoverResult
  detailHref: string
  hasOrigin: boolean
}) {
  const { item, best, distance, verdict, missing, notes } = result
  const e = best.estimate
  const priced = hasOrigin && e.complete && e.totalLowPence != null && e.totalHighPence != null && missing.length === 0
  const coverMedia = item.media?.[0]

  return (
    <article className="flex flex-col rounded-2xl overflow-hidden bg-night-800 border border-night-700 shadow-soft-lg">
      <div className={`relative h-28 bg-gradient-to-br ${TILE[item.category] ?? TILE.experience}`}>
        {coverMedia ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverMedia.image_url}
              alt={coverMedia.alt_text || item.title}
              className="h-full w-full object-cover"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-night-950/60 via-transparent to-night-950/30" />
          </>
        ) : null}
        <span className="absolute left-3 top-3 inline-flex items-center h-6 px-2.5 rounded-full bg-night-900/70 backdrop-blur text-xs font-medium text-mist">
          {CATEGORY_LABELS[item.category]}
        </span>
        <span className="absolute right-3 top-3 inline-flex items-center h-6 px-2.5 rounded-full bg-night-900/70 backdrop-blur text-xs text-mist-muted">
          {item.nights === 0 ? 'Day trip' : `${item.nights} night${item.nights === 1 ? '' : 's'}`}
        </span>
      </div>

      <div className="flex-1 p-4 sm:p-5 flex flex-col">
        <h3 className="text-[17px] font-semibold leading-snug">
          <Link href={detailHref} className="hover:text-sky-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 rounded">
            {item.title}
          </Link>
        </h3>
        <p className="mt-0.5 text-[13px] text-mist-muted">
          {item.where}
          {hasOrigin && distance
            ? ` · about ${Math.round(distance.roadMiles)} miles, ${formatDuration(distance.driveMinutes)} each way by car`
            : ''}
        </p>
        <p className="mt-2 text-sm text-mist-muted">{item.summary}</p>
        <p className="mt-2 text-xs text-mist-faint">{describeSchedule(item)}</p>

        <div className="mt-auto pt-4">
        <div className="rounded-xl bg-night-900 border border-night-700 p-3.5">
          {!hasOrigin ? (
            <>
              <p className="text-sm font-medium">Add your starting point to see your cost</p>
              <p className="mt-0.5 text-xs text-mist-muted">
                {item.adultTicketPence == null
                  ? 'Ticket price depends on the act.'
                  : item.adultTicketPence === 0
                    ? 'Free to enter. Travel and parking are the costs.'
                    : `Adult ticket around ${formatGbp(item.adultTicketPence)}, an estimate.`}
              </p>
            </>
          ) : priced ? (
            <>
              <div className="flex items-baseline justify-between gap-2 flex-wrap">
                <p className="text-2xl font-semibold tracking-tight" data-testid="card-price">
                  {formatPriceRange(e.totalLowPence!, e.totalHighPence!)}
                </p>
                <span className="text-xs text-mist-muted">total, {MODE_LABEL[best.mode] ?? ''}</span>
              </div>
              {e.perPersonLowPence != null && e.perPersonHighPence != null ? (
                <p className="text-xs text-mist-muted mt-0.5">
                  About {formatPriceRange(e.perPersonLowPence, e.perPersonHighPence)} a person
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <ConfidenceBadge confidence={e.confidence} />
                <VerdictChip verdict={verdict} />
              </div>
            </>
          ) : (
            <>
              <p className="text-sm font-medium">Not a full price yet</p>
              <p className="mt-0.5 text-xs text-mist-muted">
                {formatGbp(e.knownLowPence)} priced so far. Still needed: {missing.join(', ')}.
              </p>
              <div className="mt-2">
                <VerdictChip verdict={verdict} />
              </div>
            </>
          )}
          {priced && result.alternatives.length > 0 ? (
            <p className="mt-2 text-xs text-mist-faint">
              {result.alternatives
                .filter((a) => a.estimate.complete && a.estimate.totalLowPence != null)
                .map(
                  (a) =>
                    `${MODE_LABEL[a.mode] ?? a.mode} ${formatPriceRange(a.estimate.totalLowPence!, a.estimate.totalHighPence!)}`
                )
                .join(' · ')}
            </p>
          ) : null}
          {notes.length > 0 ? <p className="mt-2 text-xs text-mist-faint">{notes[0]}</p> : null}
        </div>

        <div className="mt-4 flex flex-wrap gap-2 items-start">
          <Link
            href={detailHref}
            className="inline-flex items-center h-11 px-5 rounded-full bg-sky-400 text-night-950 text-sm font-medium hover:bg-sky-300 active:scale-[0.985] transition"
          >
            Calculate cost
          </Link>
          <SaveExperienceButton item={item} estimate={{ input: best.input, result: best.estimate }} />
        </div>
        </div>
      </div>
    </article>
  )
}
