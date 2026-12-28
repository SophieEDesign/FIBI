'use client'

import { useState } from 'react'
import { detailCard, fieldClass, focusRing, primaryButton, secondaryButton } from '@/components/CalendarView/styles'

const labelClass = 'mb-1 block text-sm text-secondary'
const inputClass = `${fieldClass} w-full`

export default function ClaimBoardPanel({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [handle, setHandle] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch(`/api/board/${slug}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          claimant_name: name,
          claimant_email: email,
          claimant_handle: handle,
          message,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || "That didn't work. Try again.")
      }
      setSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setSubmitting(false)
    }
  }

  if (sent) {
    return (
      <p role="status" className={`${detailCard} max-w-xl px-5 py-4 text-sm`}>
        Thanks. We&apos;ll be in touch if this board is yours.
      </p>
    )
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-sm text-secondary">Is this your board?</p>
        <button type="button" onClick={() => setOpen(true)} className={secondaryButton}>
          Claim this board
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className={`${detailCard} max-w-xl space-y-3 p-5 text-sm`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[15px] font-medium">Claim this board</p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className={`rounded-lg px-2 py-1 text-sm text-secondary hover:text-[color:var(--text-primary)] ${focusRing}`}
        >
          Close
        </button>
      </div>
      <p className="text-sm leading-relaxed text-secondary">
        Tell us this board is yours. We can add your name to it and talk through any changes.
        We&apos;ll write to you before anything changes.
      </p>

      <div>
        <label className={labelClass} htmlFor="claim-name">
          Your name
        </label>
        <input
          id="claim-name"
          type="text"
          required
          maxLength={80}
          autoFocus
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor="claim-email">
          Email
        </label>
        <input
          id="claim-email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor="claim-handle">
          Handle or link (optional)
        </label>
        <input
          id="claim-handle"
          type="text"
          maxLength={80}
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          className={inputClass}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor="claim-message">
          Message (optional)
        </label>
        <textarea
          id="claim-message"
          rows={2}
          maxLength={800}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className={inputClass}
        />
      </div>

      {error ? (
        <p role="alert" className="text-sm text-[color:var(--status-danger-fg)]">
          {error}
        </p>
      ) : null}

      <button type="submit" disabled={submitting} className={primaryButton}>
        {submitting ? 'Sending…' : 'Send claim'}
      </button>
    </form>
  )
}
