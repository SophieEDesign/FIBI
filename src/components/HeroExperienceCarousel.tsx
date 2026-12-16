'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { formatGbpWhole } from '@/lib/costing/currency'
import { coverForExperience } from '@/lib/discover/editorial-images'
import { getCatalogueItem } from '@/lib/discover/catalogue'
import { CATEGORY_LABELS } from '@/lib/discover/types'

const HERO_IDS = [
  'durdle-door',
  'bath-weekend',
  'newquay-surf-lesson',
  'borough-market',
  'lake-district-weekend',
  'longleat',
] as const

const SAVE_BADGES = [
  'Saved from Instagram',
  'Saved from TikTok',
  'Saved for later',
  'From a FIBI guide',
  'Saved from Instagram',
  'Saved from TikTok',
] as const

function priceLine(where: string, adultTicketPence: number | null): string {
  if (adultTicketPence === 0) return `${where} · Free to enter`
  if (adultTicketPence != null && adultTicketPence > 0) {
    return `${where} · From ${formatGbpWhole(adultTicketPence)}`
  }
  return where
}

/**
 * Hero visual: a calm horizontal carousel of inspiring experiences.
 */
export default function HeroExperienceCarousel() {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(true)

  const items = HERO_IDS.map((id, index) => {
    const item = getCatalogueItem(id)
    if (!item) return null
    return { item, badge: SAVE_BADGES[index] ?? 'Saved for later' }
  }).filter(Boolean) as Array<{
    item: NonNullable<ReturnType<typeof getCatalogueItem>>
    badge: string
  }>

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    const maxScroll = el.scrollWidth - el.clientWidth
    setCanPrev(el.scrollLeft > 8)
    setCanNext(el.scrollLeft < maxScroll - 8)

    const cards = Array.from(el.querySelectorAll<HTMLElement>('[data-hero-card]'))
    if (cards.length === 0) return
    const mid = el.scrollLeft + el.clientWidth / 2
    let closest = 0
    let closestDist = Infinity
    cards.forEach((card, i) => {
      const center = card.offsetLeft + card.offsetWidth / 2
      const dist = Math.abs(center - mid)
      if (dist < closestDist) {
        closestDist = dist
        closest = i
      }
    })
    setActiveIndex(closest)
  }, [])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    updateScrollState()
    el.addEventListener('scroll', updateScrollState, { passive: true })
    window.addEventListener('resize', updateScrollState)
    return () => {
      el.removeEventListener('scroll', updateScrollState)
      window.removeEventListener('resize', updateScrollState)
    }
  }, [updateScrollState])

  const scrollByCard = (dir: -1 | 1) => {
    const el = scrollerRef.current
    if (!el) return
    const card = el.querySelector<HTMLElement>('[data-hero-card]')
    const step = (card?.offsetWidth ?? 300) + 16
    el.scrollBy({ left: dir * step, behavior: 'smooth' })
  }

  if (items.length === 0) return null

  return (
    <div className="relative" aria-label="Featured experiences">
      <div
        ref={scrollerRef}
        className="flex gap-4 overflow-x-auto snap-x snap-mandatory scrollbar-none pb-1 scroll-smooth [padding-inline:max(1.25rem,calc((100%-1180px)/2+1.25rem))] sm:[padding-inline:max(2rem,calc((100%-1180px)/2+2rem))]"
      >
        {items.map(({ item, badge }, index) => {
          const cover = coverForExperience(item)
          return (
            <article
              key={item.id}
              data-hero-card
              className={`group relative w-[min(86vw,320px)] sm:w-[340px] shrink-0 snap-center sm:snap-start overflow-hidden rounded-[28px] border border-night-600 bg-night-800 shadow-[0_40px_80px_rgba(0,0,0,0.35)] transition-opacity duration-500 ease-out ${
                activeIndex === index ? 'opacity-100' : 'opacity-70'
              }`}
            >
              <div className="relative aspect-[4/5]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cover.src}
                  alt={cover.alt}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-slow ease-out group-hover:scale-[1.03]"
                  loading={index === 0 ? 'eager' : 'lazy'}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-night-950 via-night-950/25 to-transparent" />
                <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-night-950/60 px-2.5 py-1 text-xs text-mist backdrop-blur">
                  <span className="h-[7px] w-[7px] rounded-full bg-orchid-400" />
                  {badge}
                </span>
                <div className="absolute inset-x-0 bottom-0 p-5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-sky-300">
                    {CATEGORY_LABELS[item.category]}
                  </p>
                  <p className="mt-1 text-xl font-semibold leading-snug text-mist">{item.title}</p>
                  <p className="mt-1 text-[13px] text-mist/85">{priceLine(item.where, item.adultTicketPence)}</p>
                  <p className="mt-2 text-sm text-mist-muted line-clamp-2">{item.summary}</p>
                  <Link
                    href={`/discover/${item.id}`}
                    className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-full bg-sky-400 text-[15px] font-medium text-night-950 transition hover:bg-sky-300 active:scale-[0.985]"
                  >
                    Discover this experience
                  </Link>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      <div className="mt-5 flex items-center justify-between gap-4 px-5 sm:px-8 max-w-[1180px] mx-auto">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Carousel position">
          {items.map((entry, i) => (
            <button
              key={entry.item.id}
              type="button"
              role="tab"
              aria-selected={activeIndex === i}
              aria-label={`Show ${entry.item.title}`}
              onClick={() => {
                const el = scrollerRef.current
                const card = el?.querySelectorAll<HTMLElement>('[data-hero-card]')[i]
                card?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
              }}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                activeIndex === i ? 'w-6 bg-sky-400' : 'w-1.5 bg-night-600 hover:bg-night-500'
              }`}
            />
          ))}
        </div>

        <div className="hidden sm:flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollByCard(-1)}
            disabled={!canPrev}
            aria-label="Previous experience"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-night-600 bg-night-800/80 text-mist transition hover:bg-night-700 disabled:opacity-35 disabled:pointer-events-none"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => scrollByCard(1)}
            disabled={!canNext}
            aria-label="Next experience"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-night-600 bg-night-800/80 text-mist transition hover:bg-night-700 disabled:opacity-35 disabled:pointer-events-none"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
