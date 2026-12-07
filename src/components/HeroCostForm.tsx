'use client'

import Link from 'next/link'
import { useState } from 'react'

const WHERE_OPTIONS = [
  { value: '', label: 'Anywhere' },
  { value: 'near', label: 'Near me' },
] as const

const CATEGORIES: Array<{ href: string; label: string }> = [
  { href: '/discover?category=day_out', label: 'Days out' },
  { href: '/discover?category=event', label: 'Events' },
  { href: '/discover?category=festival', label: 'Festivals' },
  { href: '/discover?category=restaurant', label: 'Food & drink' },
  { href: '/discover?category=weekend_break', label: 'Getaways' },
  { href: '/travel-guides', label: 'Hidden gems' },
]

const field =
  'w-full h-11 px-3.5 rounded-xl border border-night-600 bg-night-900 text-mist text-[15px] placeholder:text-mist-faint focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-transparent'
const labelCls = 'block text-[13px] font-medium text-mist-muted mb-1.5'

/**
 * Homepage discovery explorer. Costing stays available on /discover as optional filters.
 */
export default function HeroCostForm() {
  const [whereMode, setWhereMode] = useState<string>('')
  const [from, setFrom] = useState('')
  const [query, setQuery] = useState('')

  const nearMe = whereMode === 'near'

  return (
    <div className="text-left space-y-4">
      <form action="/discover" method="get" aria-label="Discover experiences">
        <div className="flex flex-col gap-3">
          <div>
            <label htmlFor="hero-what" className={labelCls}>
              What would you love to do?
            </label>
            <input
              id="hero-what"
              name="q"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Days out, festivals, food, getaways…"
              className={field}
            />
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label htmlFor="hero-where" className={labelCls}>
                Where?
              </label>
              <select
                id="hero-where"
                value={whereMode}
                onChange={(e) => setWhereMode(e.target.value)}
                className={field}
              >
                {WHERE_OPTIONS.map((option) => (
                  <option key={option.value || 'anywhere'} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {nearMe ? (
              <div className="min-w-0 flex-1">
                <label htmlFor="hero-from" className={labelCls}>
                  Starting postcode or town
                </label>
                <input
                  id="hero-from"
                  name="from"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  placeholder="SO50 5AA or Eastleigh"
                  autoComplete="postal-code"
                  className={field}
                />
                <input type="hidden" name="miles" value="50" />
              </div>
            ) : null}

            <button
              type="submit"
              className="h-11 shrink-0 px-6 rounded-full bg-gradient-to-r from-sky-400 via-orchid-400 to-gold-400 text-[15px] font-medium text-night-950 shadow-soft-lg hover:brightness-105 active:scale-[0.985] transition sm:self-end"
            >
              Explore experiences
            </button>
          </div>
        </div>
      </form>

      <div className="flex flex-wrap gap-2" aria-label="Browse by type">
        {CATEGORIES.map((chip) => (
          <Link
            key={chip.href}
            href={chip.href}
            className="inline-flex h-9 items-center rounded-full border border-night-600 px-3.5 text-[13px] font-medium text-mist-muted hover:border-sky-400/60 hover:text-mist transition-colors"
          >
            {chip.label}
          </Link>
        ))}
      </div>
    </div>
  )
}
