'use client'

import { useState } from 'react'

const STEPS = [
  {
    src: '/guides/step-1.png',
    label: 'Step 1',
    title: 'Find something you like',
    body: 'On TikTok or Instagram, open a place you want to keep.',
  },
  {
    src: '/guides/step-2.png',
    label: 'Step 2',
    title: 'Tap Share',
    body: 'Choose Fibi — or Copy Link on iPhone.',
  },
  {
    src: '/guides/step-3.png',
    label: 'Step 3',
    title: 'Paste into Fibi',
    body: 'Open Fibi, paste the link, and tap Save.',
  },
  {
    src: '/guides/step-4.png',
    label: 'Step 4',
    title: 'It lands in your places',
    body: 'Ready to add to a trip whenever you are.',
  },
] as const

type HowToShareGuideProps = {
  /** Compact animated GIF for modals; step screenshots on the how-to page. */
  variant?: 'gif' | 'steps'
  className?: string
}

/**
 * Visual how-to for saving / sharing into Fibi — built from app screenshots.
 */
export default function HowToShareGuide({
  variant = 'steps',
  className = '',
}: HowToShareGuideProps) {
  const [active, setActive] = useState(0)
  const frame =
    'w-full rounded-2xl overflow-hidden border border-gray-200 bg-gray-50 shadow-soft'

  if (variant === 'gif') {
    return (
      <div className={`${frame} ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/guides/how-to-share.gif"
          alt="How to save a place into Fibi in four steps: share, copy or choose Fibi, paste, and see it in your places."
          className="w-full h-auto block"
          loading="lazy"
        />
      </div>
    )
  }

  const step = STEPS[active]

  return (
    <div className={`grid gap-4 ${className}`}>
      <div className={`${frame} max-w-sm mx-auto w-full`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={step.src}
          src={step.src}
          alt={`${step.label}: ${step.title}. ${step.body}`}
          className="w-full h-auto block"
        />
      </div>

      <div className="max-w-sm mx-auto w-full grid gap-3">
        <div className="flex justify-center gap-2" role="tablist" aria-label="How to save steps">
          {STEPS.map((s, i) => (
            <button
              key={s.src}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-label={s.label}
              onClick={() => setActive(i)}
              className={`h-2 rounded-full transition-all ${
                i === active ? 'w-6 bg-sky-500' : 'w-2 bg-gray-300 hover:bg-gray-400'
              }`}
            />
          ))}
        </div>

        <div className="text-center px-2">
          <p className="text-xs font-medium uppercase tracking-wider text-secondary">{step.label}</p>
          <p className="mt-1 text-[17px] font-medium text-charcoal">{step.title}</p>
          <p className="mt-1 text-sm text-secondary">{step.body}</p>
        </div>

        <div className="flex gap-2 justify-center">
          <button
            type="button"
            onClick={() => setActive((i) => Math.max(0, i - 1))}
            disabled={active === 0}
            className="h-10 px-4 rounded-full border border-gray-300 text-sm font-medium text-charcoal disabled:opacity-40 hover:bg-gray-50"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => setActive((i) => Math.min(STEPS.length - 1, i + 1))}
            disabled={active === STEPS.length - 1}
            className="h-10 px-4 rounded-full bg-sky-500 text-white text-sm font-medium disabled:opacity-40 hover:bg-sky-600"
          >
            Next
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2 pt-1">
          {STEPS.map((s, i) => (
            <button
              key={s.src}
              type="button"
              onClick={() => setActive(i)}
              className={`rounded-xl overflow-hidden border transition ${
                i === active ? 'border-sky-400 ring-2 ring-sky-200' : 'border-gray-200 opacity-80 hover:opacity-100'
              }`}
              aria-label={`Show ${s.label}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.src} alt="" className="w-full h-auto block" />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
