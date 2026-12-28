'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getGuestSaves } from '@/lib/guest-saves'
import { saveCatalogueItem } from '@/lib/discover/save'
import type { CostEstimate, CostEstimateInput } from '@/lib/costing/types'
import type { CatalogueItem } from '@/lib/discover/types'

type State = 'idle' | 'saving' | 'saved' | 'guest' | 'error'

/**
 * Keeps an experience. Works without an account: guests keep it on this device and are
 * invited to create an account so it follows them.
 */
export default function SaveExperienceButton({
  item,
  estimate,
  tone = 'night',
  className = '',
  label = 'Save this experience',
  initiallySaved = false,
  size = 'md',
}: {
  item: CatalogueItem
  estimate?: { input: CostEstimateInput; result: CostEstimate }
  tone?: 'night' | 'app'
  className?: string
  label?: string
  /** True when the signed-in person has already saved this. */
  initiallySaved?: boolean
  size?: 'sm' | 'md'
}) {
  const [state, setState] = useState<State>(initiallySaved ? 'saved' : 'idle')
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    if (initiallySaved) {
      setState('saved')
      return
    }
    if (getGuestSaves().some((s) => s.url === item.officialUrl)) setState('guest')
  }, [item.officialUrl, initiallySaved])

  async function onClick() {
    if (state === 'saving' || state === 'saved' || state === 'guest') return
    setState('saving')
    setNote(null)
    try {
      const outcome = await saveCatalogueItem(createClient(), item, estimate)
      if (outcome.kind === 'saved') {
        setState('saved')
        setNote(outcome.scenarioNote)
      } else if (outcome.kind === 'guest' || outcome.kind === 'already') {
        setState(outcome.kind === 'guest' ? 'guest' : 'saved')
      } else {
        setState('error')
        setNote(outcome.message)
      }
    } catch {
      setState('error')
      setNote("That didn't work. Try again.")
    }
  }

  const base = tone === 'night' ? 'border-night-600 text-mist hover:bg-night-700' : 'border-gray-300 text-gray-800 hover:bg-gray-50'
  const done = tone === 'night' ? 'border-sky-400/50 text-sky-300' : 'border-sky-300 text-sky-700'

  const text =
    state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'guest' ? 'Saved on this device' : label
  const sizing = size === 'sm' ? 'h-9 px-3.5 text-xs' : 'h-11 px-4 text-sm'

  return (
    <div className={className}>
      <button
        type="button"
        onClick={onClick}
        disabled={state === 'saving'}
        aria-pressed={state === 'saved' || state === 'guest'}
        aria-label={`${text}: ${item.title}`}
        className={`${sizing} rounded-full border font-medium transition-colors disabled:opacity-60 ${
          state === 'saved' || state === 'guest' ? done : base
        }`}
      >
        {text}
      </button>
      {state === 'guest' ? (
        <p className={`mt-2 text-xs ${tone === 'night' ? 'text-mist-muted' : 'text-gray-500'}`}>
          <Link href="/signup" className={tone === 'night' ? 'text-sky-300 hover:text-sky-200' : 'text-sky-700 hover:underline'}>
            Create a free account
          </Link>{' '}
          to keep it everywhere.
        </p>
      ) : null}
      {state === 'saved' && note ? (
        <p className={`mt-2 text-xs ${tone === 'night' ? 'text-mist-muted' : 'text-gray-500'}`}>{note}</p>
      ) : null}
      {state === 'error' && note ? (
        <p className={`mt-2 text-xs ${tone === 'night' ? 'text-red-300' : 'text-red-700'}`} role="alert">
          {note}
        </p>
      ) : null}
    </div>
  )
}
