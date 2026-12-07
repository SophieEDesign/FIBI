import Link from 'next/link'
import { coverForExperience } from '@/lib/discover/editorial-images'
import { getCatalogueItem } from '@/lib/discover/catalogue'
import { CATEGORY_LABELS } from '@/lib/discover/types'

/**
 * Hero visual: an inspiring saved experience with photography first.
 */
export default function HeroPhoneCard() {
  const item = getCatalogueItem('durdle-door')
  if (!item) return null
  const cover = coverForExperience(item)

  return (
    <div className="relative mx-auto flex w-full max-w-[340px] justify-center py-2 sm:py-6" aria-label="Example of a saved experience">
      <div className="w-full overflow-hidden rounded-[28px] border border-night-600 bg-night-800 shadow-[0_40px_80px_rgba(0,0,0,0.45)]">
        <div className="relative aspect-[4/5]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cover.src} alt={cover.alt} className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-night-950 via-night-950/20 to-transparent" />
          <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-night-950/60 px-2.5 py-1 text-xs text-mist backdrop-blur">
            <span className="h-[7px] w-[7px] rounded-full bg-orchid-400" />
            Saved from Instagram
          </span>
          <div className="absolute inset-x-0 bottom-0 p-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-sky-300">
              {CATEGORY_LABELS[item.category]}
            </p>
            <p className="mt-1 text-xl font-semibold leading-snug">{item.title}</p>
            <p className="mt-1 text-[13px] text-mist/85">
              {item.where}
              {item.adultTicketPence === 0 ? ' · Free to enter' : ''}
            </p>
            <p className="mt-2 text-sm text-mist-muted line-clamp-2">{item.summary}</p>
            <Link
              href={`/discover/${item.id}`}
              className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-full bg-sky-400 text-[15px] font-medium text-night-950 transition hover:bg-sky-300 active:scale-[0.985]"
            >
              Discover this experience
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
