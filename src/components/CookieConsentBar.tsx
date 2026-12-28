'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import {
  acceptCookieConsent,
  getCookieConsent,
  onCookieConsentChange,
  rejectCookieConsent,
} from '@/lib/cookie-consent'

const BUTTON_CLASS =
  'h-9 px-4 bg-sky-400 text-night-950 text-xs font-medium rounded-full hover:bg-sky-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mist focus-visible:ring-offset-2 focus-visible:ring-offset-night-950'

export default function CookieConsentBar() {
  const [visible, setVisible] = useState(false)
  const [reopened, setReopened] = useState(false)
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setVisible(getCookieConsent() === null)
    return onCookieConsentChange((value) => {
      setVisible(value === null)
      setReopened(value === null)
    })
  }, [])

  useEffect(() => {
    const bar = barRef.current
    if (!visible || !bar) return
    if (reopened) bar.focus({ preventScroll: true })

    const previous = document.body.style.paddingBottom
    const reserve = () => {
      document.body.style.paddingBottom = `${bar.offsetHeight}px`
    }
    reserve()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reserve)
    observer?.observe(bar)
    return () => {
      observer?.disconnect()
      document.body.style.paddingBottom = previous
    }
  }, [visible, reopened])

  if (!visible) return null

  return (
    <div
      ref={barRef}
      role="dialog"
      aria-label="Cookie consent"
      tabIndex={-1}
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-night-700 bg-night-950/95 backdrop-blur-md text-mist px-4 py-3 shadow-soft-md focus:outline-none"
    >
      <div className="max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-[12px] sm:text-sm text-mist-muted leading-snug">
          We use essential cookies to keep you signed in. With your permission, we also use Google
          Analytics cookies and cookies that remember which link or guide brought you here.{' '}
          <Link href="/privacy" className="underline hover:no-underline text-mist font-medium">
            Privacy
          </Link>
        </p>
        <div className="grid grid-cols-2 gap-2 shrink-0">
          <button type="button" onClick={rejectCookieConsent} className={BUTTON_CLASS}>
            Reject
          </button>
          <button type="button" onClick={acceptCookieConsent} className={BUTTON_CLASS}>
            Accept analytics
          </button>
        </div>
      </div>
    </div>
  )
}
