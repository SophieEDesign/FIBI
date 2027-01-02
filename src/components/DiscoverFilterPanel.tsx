'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import DiscoverSearch, { type DiscoverChipFilters } from '@/components/DiscoverSearch'
import type { DiscoverSearchDefaults } from '@/lib/discover/search-defaults'

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

export default function DiscoverFilterPanel({
  defaults,
  openOnDesktop,
  activeCount,
  chipFilters,
}: {
  defaults: DiscoverSearchDefaults
  openOnDesktop: boolean
  activeCount: number
  chipFilters: DiscoverChipFilters
}) {
  const panelId = useId()
  const titleId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const [mounted, setMounted] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)')
    const sync = () => {
      const nextMobile = media.matches
      setMobile(nextMobile)
      setOpen(nextMobile ? false : openOnDesktop)
    }
    setMounted(true)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [openOnDesktop])

  useEffect(() => {
    if (!open || !mobile) return
    const previousOverflow = document.body.style.overflow
    const trigger = triggerRef.current
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        return
      }
      if (event.key !== 'Tab' || !panelRef.current) return
      const nodes = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (node) => node.offsetParent !== null || node === closeRef.current
      )
      if (nodes.length === 0) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
      trigger?.focus()
    }
  }, [open, mobile])

  const triggerLabel = activeCount > 0 ? `Filters, ${activeCount} active` : 'Filters'
  const showDesktopPanel = mounted ? !mobile && open : openOnDesktop
  const showMobileSheet = mounted && mobile && open

  const form = (
    <DiscoverSearch
      defaults={defaults}
      idPrefix="page"
      submitLabel="Show results"
      hideCategorySelect
      chipFilters={chipFilters}
      onSubmitted={() => setOpen(false)}
    />
  )

  const sheet =
    showMobileSheet && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-[60] md:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-night-950/70"
              aria-label="Close filters"
              onClick={() => setOpen(false)}
            />
            <div
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-[28px] border border-night-700 bg-night-800 shadow-soft-lg"
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-night-700 px-5 py-4">
                <h2 id={titleId} className="text-base font-medium text-mist">
                  Filters
                </h2>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-sky-300 hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  Close
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                {form}
              </div>
            </div>
          </div>,
          document.body
        )
      : null

  return (
    <div>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={mounted ? open : openOnDesktop}
        aria-controls={panelId}
        aria-label={triggerLabel}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-night-600 bg-night-800 px-4 text-sm font-medium text-mist hover:border-sky-400/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-night-950"
      >
        Filters
        {activeCount > 0 ? (
          <span
            aria-hidden
            className="inline-flex min-w-5 items-center justify-center rounded-full bg-sky-400 px-1.5 text-[11px] font-semibold text-night-950"
          >
            {activeCount}
          </span>
        ) : null}
      </button>

      {showDesktopPanel ? (
        <div
          id={panelId}
          className="mt-3 hidden rounded-2xl border border-night-700 bg-night-800/95 p-4 shadow-soft-lg backdrop-blur sm:p-6 md:block"
        >
          {form}
        </div>
      ) : null}

      {sheet}
    </div>
  )
}
