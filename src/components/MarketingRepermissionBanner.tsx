'use client'

import { useEffect, useState } from 'react'

const CLOSED_KEY = 'fibi-repermission-closed'

function closedThisVisit(): boolean {
  try {
    return sessionStorage.getItem(CLOSED_KEY) === '1'
  } catch {
    return false
  }
}

/** Asks people who are opted in without recorded consent whether they still want updates. */
export default function MarketingRepermissionBanner() {
  const [visible, setVisible] = useState(false)
  const [saving, setSaving] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (closedThisVisit()) return
    let cancelled = false
    fetch('/api/email-preferences', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { repermission_needed?: boolean } | null) => {
        if (!cancelled && data?.repermission_needed === true) setVisible(true)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  if (!visible) return null

  const close = () => {
    try {
      sessionStorage.setItem(CLOSED_KEY, '1')
    } catch {
      // Closing still works for this page without storage.
    }
    setVisible(false)
  }

  const choose = async (keep: boolean) => {
    setSaving(keep)
    setError(null)
    try {
      const res = await fetch('/api/email-preferences', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          keep ? { marketing_opt_in: true, source: 'prompt', repermission: true } : { marketing_opt_in: false }
        ),
      })
      if (res.ok || res.status === 409) {
        setVisible(false)
        return
      }
      throw new Error('save failed')
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setSaving(null)
    }
  }

  return (
    <section
      aria-label="Email updates"
      className="border-b border-[color:var(--border-subtle)] bg-[color:var(--accent-soft)]"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm sm:px-6 lg:px-8">
        <p className="text-[color:var(--text-primary)]">Do you want product updates and tips from FIBI?</p>
        <div className="flex flex-wrap items-center gap-3">
          {error && (
            <span className="text-xs text-red-600" role="alert">
              {error}
            </span>
          )}
          <button
            type="button"
            onClick={() => choose(true)}
            disabled={saving !== null}
            className="font-medium text-[color:var(--text-brand)] hover:underline disabled:opacity-50"
          >
            {saving === true ? 'Saving…' : 'Yes, keep me posted'}
          </button>
          <button
            type="button"
            onClick={() => choose(false)}
            disabled={saving !== null}
            className="font-medium text-[color:var(--text-secondary)] hover:underline disabled:opacity-50"
          >
            {saving === false ? 'Saving…' : 'No thanks'}
          </button>
          <button
            type="button"
            onClick={close}
            disabled={saving !== null}
            aria-label="Close without choosing"
            className="px-1 text-lg leading-none text-[color:var(--text-secondary)] disabled:opacity-50"
          >
            ×
          </button>
        </div>
      </div>
    </section>
  )
}
