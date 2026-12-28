'use client'

import { useEffect, useState } from 'react'
import { MARKETING_PROMPT_COOKIE } from '@/lib/marketing-prompt'

function clearPromptCookie() {
  document.cookie = `${MARKETING_PROMPT_COOKIE}=; path=/; max-age=0; SameSite=Lax`
}

/** One-time, optional updates choice for people who signed up with Google or a magic link. */
export default function MarketingOptInPrompt() {
  const [visible, setVisible] = useState(false)
  const [checked, setChecked] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!document.cookie.split('; ').includes(`${MARKETING_PROMPT_COOKIE}=1`)) return
    let cancelled = false
    fetch('/api/email-preferences', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { marketing_opt_in?: boolean } | null) => {
        if (cancelled || !data) return
        if (data.marketing_opt_in) clearPromptCookie()
        else setVisible(true)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  if (!visible) return null

  const close = () => {
    clearPromptCookie()
    setVisible(false)
  }

  const save = async () => {
    if (!checked) {
      close()
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/email-preferences', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ marketing_opt_in: true, source: 'prompt' }),
      })
      if (!res.ok) throw new Error('save failed')
      close()
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      aria-label="Email updates"
      className="border-b border-[color:var(--border-subtle)] bg-[color:var(--accent-soft)]"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm sm:px-6 lg:px-8">
        <label className="flex items-start gap-2 text-[color:var(--text-primary)]">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <span>
            Send me product updates and tips
            <span className="block text-xs text-[color:var(--text-secondary)]">Optional. You can unsubscribe anytime.</span>
          </span>
        </label>
        <div className="flex items-center gap-3">
          {error && (
            <span className="text-xs text-red-600" role="alert">
              {error}
            </span>
          )}
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="font-medium text-[color:var(--text-brand)] hover:underline disabled:opacity-50"
          >
            {saving ? 'Saving…' : checked ? 'Keep me posted' : 'No thanks'}
          </button>
        </div>
      </div>
    </section>
  )
}
