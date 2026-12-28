'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { AnalyticsEvents, trackEvent } from '@/lib/analytics'
import { MAX_TASTE_CHIPS, TASTE_CHIPS, tasteChip, type TasteChipId } from '@/lib/discover/taste'

const SAVE_DELAY_MS = 600

type Status = 'idle' | 'saving' | 'saved' | 'error'

export default function TasteChips({
  initialChips,
  coldStart,
  hasHome,
}: {
  initialChips: TasteChipId[]
  /** No saves and no picks yet, so the chips open straight away. */
  coldStart: boolean
  hasHome: boolean
}) {
  const router = useRouter()
  const [chips, setChips] = useState<TasteChipId[]>(initialChips)
  const [open, setOpen] = useState(coldStart && initialChips.length === 0)
  const [startedCold] = useState(coldStart)
  const [status, setStatus] = useState<Status>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<TasteChipId[] | null>(null)
  const queue = useRef<Promise<void>>(Promise.resolve())

  function flush() {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const next = pending.current
    if (!next) return
    pending.current = null
    setStatus('saving')
    queue.current = queue.current.then(async () => {
      try {
        const response = await fetch('/api/taste-preferences', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chips: next }),
          keepalive: true,
        })
        if (!response.ok) throw new Error('save failed')
        trackEvent(AnalyticsEvents.forYouTasteUpdate, { chips_count: next.length })
        if (!pending.current) {
          setStatus('saved')
          router.refresh()
        }
      } catch {
        setStatus('error')
      }
    })
  }

  const flushRef = useRef(flush)
  flushRef.current = flush
  useEffect(() => () => flushRef.current(), [])

  function toggle(id: TasteChipId) {
    const selected = chips.includes(id)
    if (!selected && chips.length >= MAX_TASTE_CHIPS) return
    const next = selected ? chips.filter((c) => c !== id) : [...chips, id]
    setChips(next)
    setStatus('idle')
    pending.current = next
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => flushRef.current(), SAVE_DELAY_MS)
  }

  function done() {
    flush()
    setOpen(false)
  }

  const homeLink = hasHome ? null : (
    <Link href="/profile" className="text-sm text-sky-300 hover:text-sky-200">
      Set your home for distance and costs
    </Link>
  )

  const statusText =
    status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : status === 'error' ? "That didn't work. Try again." : ''

  if (!open) {
    return (
      <section className="mt-8" aria-label="Tune your For you">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[20px] border border-night-700 bg-night-800/60 px-4 py-3 text-sm">
          {chips.length > 0 ? (
            <p className="text-mist-muted">
              <span className="text-mist">Your picks:</span> {chips.map((id) => tasteChip(id).label).join(', ')}
              <span aria-hidden> · </span>
              <button type="button" onClick={() => setOpen(true)} className="font-medium text-sky-300 hover:text-sky-200">
                Edit
              </button>
            </p>
          ) : (
            <button type="button" onClick={() => setOpen(true)} className="font-medium text-sky-300 hover:text-sky-200">
              Tune your For you
            </button>
          )}
          <span className="text-xs text-mist-faint" role="status">
            {statusText}
          </span>
          {homeLink ? <span className="sm:ml-auto">{homeLink}</span> : null}
        </div>
      </section>
    )
  }

  const full = chips.length >= MAX_TASTE_CHIPS

  return (
    <section className="mt-8 rounded-[22px] border border-night-700 bg-night-800/80 p-5 sm:p-6" aria-label="Tune your For you">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-mist">Tune your For you</h2>
          <p className="mt-1 text-sm text-mist-muted">
            {startedCold
              ? "Pick a few things you love and we'll shape this page around you."
              : 'Pick a few things you love. We will use them alongside what you save.'}
          </p>
        </div>
        <button
          type="button"
          onClick={done}
          className="shrink-0 inline-flex h-9 items-center rounded-full border border-night-600 px-4 text-sm font-medium text-mist hover:bg-night-700"
        >
          Done
        </button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {TASTE_CHIPS.map((chip) => {
          const pressed = chips.includes(chip.id)
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={pressed}
              disabled={!pressed && full}
              onClick={() => toggle(chip.id)}
              className={`inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium transition-colors disabled:opacity-40 ${
                pressed
                  ? 'border-sky-400 bg-sky-400 text-night-950'
                  : 'border-night-600 text-mist hover:border-sky-400/60'
              }`}
            >
              {chip.label}
            </button>
          )
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-xs text-mist-faint">
          {full ? `That's ${MAX_TASTE_CHIPS}. Remove one to pick another.` : `Pick up to ${MAX_TASTE_CHIPS}.`}
        </p>
        <span className="text-xs text-sky-300" role="status">
          {statusText}
        </span>
        {homeLink ? <span className="sm:ml-auto">{homeLink}</span> : null}
      </div>
    </section>
  )
}
