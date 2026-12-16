'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

const STORAGE_KEY = 'cookie_consent'

export default function CookieConsentBar() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const consent = localStorage.getItem(STORAGE_KEY)
    if (consent !== 'accepted') {
      setVisible(true)
    }
  }, [])

  const accept = () => {
    if (typeof window === 'undefined') return
    localStorage.setItem(STORAGE_KEY, 'accepted')
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div
      role="dialog"
      aria-label="Cookie consent"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-night-700 bg-night-950/95 backdrop-blur-md text-mist px-4 py-2.5 shadow-soft-md"
    >
      <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
        <p className="text-[12px] sm:text-sm text-mist-muted leading-snug">
          We use cookies to keep you signed in. No ads or tracking.{' '}
          <Link href="/privacy" className="underline hover:no-underline text-mist font-medium">
            Privacy
          </Link>
        </p>
        <button
          type="button"
          onClick={accept}
          className="shrink-0 h-8 px-3.5 bg-sky-400 text-night-950 text-xs font-medium rounded-full hover:bg-sky-300 transition-colors"
        >
          OK
        </button>
      </div>
    </div>
  )
}
