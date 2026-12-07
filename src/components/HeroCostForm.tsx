'use client'

import { useState } from 'react'

const WHO = [
  { value: '2|8,5', label: '2 adults, 2 children' },
  { value: '2|', label: '2 adults' },
  { value: '1|7', label: '1 adult, 1 child' },
  { value: '1|', label: 'Just me' },
  { value: '4|', label: 'Group of friends' },
] as const

const field =
  'w-full h-11 px-3.5 rounded-xl border border-night-600 bg-night-900 text-mist text-[15px] placeholder:text-mist-faint focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-transparent'
const label = 'block text-[13px] font-medium text-mist-muted mb-1.5'

/**
 * The short homepage cost form from the hero mock: postcode, who's coming, one button.
 */
export default function HeroCostForm() {
  const [from, setFrom] = useState('')
  const [who, setWho] = useState<string>(WHO[0].value)
  const [adults, children] = who.split('|')

  return (
    <form action="/discover" method="get" className="text-left" aria-label="See what a day out costs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:flex-wrap">
        <div className="min-w-0 flex-1 basis-[180px]">
          <label htmlFor="hero-from" className={label}>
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
        </div>
        <div className="min-w-0 flex-1 basis-[180px]">
          <label htmlFor="hero-who" className={label}>
            Who&apos;s coming
          </label>
          <select id="hero-who" value={who} onChange={(e) => setWho(e.target.value)} className={field}>
            {WHO.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <input type="hidden" name="adults" value={adults} />
          <input type="hidden" name="children" value={children} />
        </div>
        <button
          type="submit"
          className="h-11 shrink-0 px-6 rounded-full bg-gradient-to-r from-sky-400 via-orchid-400 to-gold-400 text-[15px] font-medium text-night-950 shadow-soft-lg hover:brightness-105 active:scale-[0.985] transition sm:self-end"
        >
          See what it costs
        </button>
      </div>
    </form>
  )
}
