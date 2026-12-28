'use client'

import { useEffect, useRef } from 'react'
import type { Itinerary } from '@/types/database'
import { PlansIcon } from './icons'
import { focusRing } from './styles'

const chipBase = `inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm transition-colors duration-fast md:text-[15px] ${focusRing}`
const chipIdle =
  'border-[color:var(--border-subtle)] bg-transparent text-secondary hover:border-[color:var(--border-default)] hover:text-[color:var(--text-primary)]'
const chipActive = 'border-transparent bg-accent font-medium text-[color:var(--accent-fg)]'

export default function TripSwitcher({
  itineraries,
  selectedId,
  onSelect,
  onCreate,
}: {
  itineraries: Itinerary[]
  selectedId: string
  onSelect: (id: string | null) => void
  onCreate: () => void
}) {
  const rowRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const row = rowRef.current
    const chip = row?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!row || !chip) return
    const left = chip.offsetLeft
    const right = left + chip.offsetWidth
    if (left >= row.scrollLeft && right <= row.scrollLeft + row.clientWidth) return
    row.scrollTo({ left: Math.max(0, left - 16), behavior: 'smooth' })
  }, [selectedId, itineraries.length])

  return (
    <div
      ref={rowRef}
      role="group"
      aria-label="Your trips"
      className="relative -mx-1 -my-1 flex items-center gap-2 overflow-x-auto overscroll-x-contain p-1 scrollbar-none"
    >
      <button type="button" onClick={() => onSelect(null)} className={`${chipBase} ${chipIdle}`}>
        All trips
      </button>
      {itineraries.map((itinerary) => {
        const selected = itinerary.id === selectedId
        return (
          <button
            key={itinerary.id}
            type="button"
            aria-current={selected ? 'true' : undefined}
            onClick={() => onSelect(itinerary.id)}
            className={`${chipBase} ${selected ? chipActive : chipIdle}`}
          >
            <span className="max-w-[16rem] truncate">{itinerary.name}</span>
          </button>
        )
      })}
      <button
        type="button"
        onClick={onCreate}
        className={`${chipBase} border-dashed border-[color:var(--border-strong)] bg-transparent text-secondary hover:border-accent hover:text-[color:var(--text-link)]`}
      >
        <PlansIcon name="plus" />
        Create a plan
      </button>
    </div>
  )
}
