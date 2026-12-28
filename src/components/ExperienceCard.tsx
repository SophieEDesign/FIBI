import Link from 'next/link'
import { formatDuration } from '@/lib/costing/distance'
import { formatGbp, formatGbpWhole, formatPriceRange } from '@/lib/costing/currency'
import { coverForExperience } from '@/lib/discover/editorial-images'
import { isFreeExperience } from '@/lib/discover/quick-filters'
import { CATEGORY_LABELS, type CatalogueItem, type DiscoverResult, type Verdict } from '@/lib/discover/types'
import SaveExperienceButton from '@/components/SaveExperienceButton'

function formatScheduleDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function describeSchedule(item: CatalogueItem): string {
  if (item.schedule.type === 'permanent') return 'Any day'
  if (item.schedule.type === 'recurring') return item.schedule.note
  const start = formatScheduleDate(item.schedule.start)
  if (!item.schedule.end || item.schedule.end === item.schedule.start) return start
  return `${start} – ${formatScheduleDate(item.schedule.end)}`
}

const VERDICT_COPY: Record<Verdict, { text: string; classes: string } | null> = {
  fits: { text: 'Fits your plan', classes: 'bg-emerald-400/20 text-emerald-200 border-emerald-400/30' },
  borderline: { text: 'Close to plan', classes: 'bg-amber-300/15 text-amber-100 border-amber-300/30' },
  over: { text: 'Above budget', classes: 'bg-night-900/70 text-mist-muted border-night-600' },
  might_fit: null,
  no_budget: null,
}

export function VerdictChip({ verdict }: { verdict: Verdict }) {
  const copy = VERDICT_COPY[verdict]
  if (!copy) return null
  return (
    <span className={`inline-flex items-center h-6 px-2.5 rounded-full border text-xs font-medium backdrop-blur ${copy.classes}`}>
      {copy.text}
    </span>
  )
}

export default function ExperienceCard({
  result,
  detailHref,
  hasOrigin,
  featured = false,
  initiallySaved = false,
}: {
  result: DiscoverResult
  detailHref: string
  hasOrigin: boolean
  featured?: boolean
  initiallySaved?: boolean
}) {
  const { item, best, distance, verdict, missing } = result
  const e = best.estimate
  const priced = hasOrigin && e.complete && e.totalLowPence != null && e.totalHighPence != null && missing.length === 0
  const cover = coverForExperience(item)
  const schedule = describeSchedule(item)
  const showSchedule = item.schedule.type !== 'permanent'
  const ticket = item.adultTicketPence

  return (
    <article
      className={`group relative flex flex-col overflow-hidden rounded-[22px] border border-night-700 bg-night-800 shadow-soft-lg transition-[transform,box-shadow] duration-base ease-out hover:-translate-y-0.5 hover:shadow-soft-xl ${
        featured ? 'sm:col-span-2 lg:col-span-2' : ''
      }`}
    >
      <Link href={detailHref} className={`relative block overflow-hidden bg-night-900 ${featured ? 'aspect-[16/10]' : 'aspect-[4/5]'}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={cover.src}
          alt={cover.alt}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-slow ease-out group-hover:scale-[1.03]"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-night-950 via-night-950/25 to-night-950/20" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-2">
          <span className="inline-flex items-center h-7 px-2.5 rounded-full bg-night-950/55 backdrop-blur text-xs font-medium text-mist">
            {CATEGORY_LABELS[item.category]}
          </span>
          {item.familyFriendly === true ? (
            <span className="inline-flex items-center h-7 px-2.5 rounded-full bg-night-950/55 backdrop-blur text-xs text-mist">
              Family-friendly
            </span>
          ) : null}
          {showSchedule ? (
            <span className="inline-flex items-center h-7 px-2.5 rounded-full bg-night-950/55 backdrop-blur text-xs text-mist-muted">
              {schedule}
            </span>
          ) : null}
        </div>
        {priced ? (
          <div className="absolute right-3 top-3">
            <VerdictChip verdict={verdict} />
          </div>
        ) : null}
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
          <h3 className={`font-semibold leading-snug text-mist ${featured ? 'text-[22px] sm:text-[26px]' : 'text-[17px]'}`}>
            {item.title}
          </h3>
          <p className="mt-1 text-[13px] text-mist/85">
            {item.where}
            {hasOrigin && distance
              ? ` · about ${Math.round(distance.roadMiles)} miles, ${formatDuration(distance.driveMinutes)}`
              : ''}
          </p>
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <p className="text-sm leading-relaxed text-mist-muted line-clamp-2">{item.summary}</p>

        {priced ? (
          <p className="text-sm text-mist">
            <span className="font-semibold tracking-tight">{formatPriceRange(e.totalLowPence!, e.totalHighPence!)}</span>
            <span className="text-mist-muted"> estimated for your party</span>
          </p>
        ) : isFreeExperience(item) ? (
          <p className="text-sm text-mist-muted">Free to enter</p>
        ) : ticket != null && ticket > 0 ? (
          <p className="text-sm text-mist-muted">
            From{' '}
            <span className="font-semibold text-mist">
              {ticket % 100 === 0 ? formatGbpWhole(ticket) : formatGbp(Math.round(ticket))}
            </span>{' '}
            per adult
          </p>
        ) : (
          <p className="text-sm text-mist-faint">Plan when you&apos;re ready</p>
        )}

        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <Link
            href={detailHref}
            className="inline-flex items-center h-10 px-4 rounded-full bg-sky-400 text-night-950 text-sm font-medium hover:bg-sky-300 active:scale-[0.985] transition"
          >
            View experience
          </Link>
          <SaveExperienceButton item={item} estimate={{ input: best.input, result: best.estimate }} label="Save" initiallySaved={initiallySaved} />
        </div>
      </div>
    </article>
  )
}
