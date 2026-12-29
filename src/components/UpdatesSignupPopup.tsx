'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'

const QUIET_PATHS = ['/suggest', '/add']

const DISMISS_KEY = 'fibi_updates_popup_dismissed_at'
const SUBSCRIBED_KEY = 'fibi_updates_subscribed'
const DISMISS_DAYS = 30
const SHOW_AFTER_MS = 10_000

type Status = 'idle' | 'loading' | 'success' | 'error'

/**
 * Soft email signup for occasional product updates.
 * Shows once visitors have settled in; remembers dismiss / success in localStorage.
 */
export default function UpdatesSignupPopup({
  openSignal = 0,
}: {
  /** Increment to force-open (e.g. footer "Get updates" link). */
  openSignal?: number
}) {
  const pathname = usePathname()
  const titleId = useId()
  const descId = useId()
  const skipAutoOpen = QUIET_PATHS.some((path) => pathname === path || pathname?.startsWith(`${path}/`))
  const [visible, setVisible] = useState(false)
  const [source, setSource] = useState<'popup' | 'footer'>('popup')
  const [email, setEmail] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [message, setMessage] = useState<string | null>(null)

  const markDismissed = useCallback(() => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()))
    } catch {
      // ignore
    }
  }, [])

  const close = useCallback(() => {
    setVisible(false)
    markDismissed()
  }, [markDismissed])

  useEffect(() => {
    if (openSignal > 0) {
      setSource('footer')
      setVisible(true)
      setStatus('idle')
      setMessage(null)
    }
  }, [openSignal])

  useEffect(() => {
    try {
      if (localStorage.getItem(SUBSCRIBED_KEY) === '1') return
      const raw = localStorage.getItem(DISMISS_KEY)
      if (raw) {
        const dismissedAt = Number(raw)
        if (
          Number.isFinite(dismissedAt) &&
          Date.now() - dismissedAt < DISMISS_DAYS * 24 * 60 * 60 * 1000
        ) {
          return
        }
      }
    } catch {
      // ignore
    }

    if (skipAutoOpen) return

    const timer = window.setTimeout(() => setVisible(true), SHOW_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [skipAutoOpen])

  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && status !== 'loading') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [visible, status, close])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setStatus('loading')
    setMessage(null)

    try {
      const res = await fetch('/api/mailing-list', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          source,
          website: honeypot,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setStatus('error')
        setMessage(typeof data.error === 'string' ? data.error : "That didn't work. Try again.")
        return
      }

      try {
        localStorage.setItem(SUBSCRIBED_KEY, '1')
        localStorage.removeItem(DISMISS_KEY)
      } catch {
        // ignore
      }

      setStatus('success')
      setMessage(
        typeof data.message === 'string'
          ? data.message
          : "Check your inbox. If this address can join, there's a link to confirm."
      )
    } catch {
      setStatus('error')
      setMessage("That didn't work. Try again.")
    }
  }

  if (!visible) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <button
        type="button"
        className="absolute inset-0 bg-[#101028]/55 backdrop-blur-[3px]"
        aria-label="Close"
        onClick={() => status !== 'loading' && close()}
      />

      <div
        className="relative w-full max-w-[420px] rounded-[22px] border border-night-700 bg-night-900 p-6 sm:p-7 shadow-[0_24px_48px_rgba(16,16,40,0.45)] animate-[fibiPop_280ms_cubic-bezier(0.16,1,0.3,1)]"
      >
        <button
          type="button"
          onClick={() => status !== 'loading' && close()}
          className="absolute right-3 top-3 h-9 w-9 inline-flex items-center justify-center rounded-full text-mist-muted hover:bg-night-800 hover:text-mist transition-colors"
          aria-label="Close"
        >
          <span aria-hidden className="text-lg leading-none">
            ×
          </span>
        </button>

        {status === 'success' ? (
          <div className="pr-6">
            <p className="text-[12px] font-medium tracking-[0.11em] uppercase text-sky-300">Updates</p>
            <h2 id={titleId} className="mt-2 text-[22px] font-semibold tracking-[-0.02em] text-mist">
              One more step
            </h2>
            <p id={descId} className="mt-2 text-[15px] leading-relaxed text-mist-muted">
              {message}
            </p>
            <button
              type="button"
              onClick={close}
              className="mt-6 inline-flex h-11 items-center justify-center rounded-full bg-sky-400 px-5 text-[15px] font-medium text-night-950 hover:bg-sky-300 active:scale-[0.985] transition"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="pr-2" noValidate>
            <p className="text-[12px] font-medium tracking-[0.11em] uppercase text-sky-300">Updates</p>
            <h2 id={titleId} className="mt-2 text-[22px] font-semibold tracking-[-0.02em] text-mist">
              Stay gently in the loop
            </h2>
            <p id={descId} className="mt-2 text-[15px] leading-relaxed text-mist-muted">
              Occasional notes when FIBI has something useful — a new guide, a quiet product update. No rush.
              Unsubscribe anytime.
            </p>

            {/* Honeypot */}
            <label className="absolute left-[-10000px] top-auto h-px w-px overflow-hidden" aria-hidden>
              Website
              <input
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </label>

            <label htmlFor="fibi-updates-email" className="mt-5 block text-sm text-mist-muted">
              Email
            </label>
            <input
              id="fibi-updates-email"
              type="email"
              name="email"
              required
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={status === 'loading'}
              placeholder="you@example.com"
              className="mt-1.5 w-full h-11 rounded-xl border border-night-600 bg-night-950 px-3.5 text-[15px] text-mist placeholder:text-mist-faint focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-400 disabled:opacity-60"
            />

            {message && status === 'error' && (
              <p className="mt-2 text-sm text-amber-200/90" role="status">
                {message}
              </p>
            )}

            <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
              <button
                type="submit"
                disabled={status === 'loading'}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-sky-400 px-5 text-[15px] font-medium text-night-950 hover:bg-sky-300 active:scale-[0.985] transition disabled:opacity-50"
              >
                {status === 'loading' ? 'Saving…' : 'Keep me posted'}
              </button>
              <button
                type="button"
                onClick={close}
                disabled={status === 'loading'}
                className="inline-flex h-11 items-center justify-center rounded-full px-4 text-[15px] font-medium text-mist-muted hover:bg-night-800 hover:text-mist transition-colors disabled:opacity-50"
              >
                Not now
              </button>
            </div>

            <p className="mt-4 text-[12px] leading-relaxed text-mist-faint">
              By signing up you agree we can email you updates. See our{' '}
              <Link href="/privacy" className="text-sky-300 hover:text-sky-200 underline-offset-2 hover:underline">
                privacy policy
              </Link>
              .
            </p>
          </form>
        )}
      </div>

      <style>{`
        @keyframes fibiPop {
          from { opacity: 0; transform: translateY(8px) scale(0.98); }
          to { opacity: 1; transform: none; }
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-\\[fibiPop_280ms_cubic-bezier\\(0\\.16\\,1\\,0\\.3\\,1\\)\\] {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  )
}
