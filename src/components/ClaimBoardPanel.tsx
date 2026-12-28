'use client'

import { useState } from 'react'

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
      <p className="text-xs text-sky-300">
        Thanks. We&apos;ll be in touch if this board is yours.
      </p>
    )
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-xs text-mist-faint underline underline-offset-4 hover:text-mist transition-colors"
      >
        Is this your board? Claim it
      </button>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-night-700 bg-night-800/90 p-4 space-y-3 text-sm text-mist"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-sm">Claim this board</p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs text-mist-faint hover:text-mist"
        >
          Close
        </button>
      </div>
      <p className="text-xs text-mist-muted leading-relaxed">
        Tell us this board is yours. We can add your name to it and talk through any changes.
        We&apos;ll write to you before anything changes.
      </p>

      <div>
        <label className="block text-xs mb-1 text-mist-muted" htmlFor="claim-name">
          Your name
        </label>
        <input
          id="claim-name"
          type="text"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-xl border border-night-600 bg-night-900 px-3 py-2 text-sm text-mist"
        />
      </div>
      <div>
        <label className="block text-xs mb-1 text-mist-muted" htmlFor="claim-email">
          Email
        </label>
        <input
          id="claim-email"
          type="email"
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-xl border border-night-600 bg-night-900 px-3 py-2 text-sm text-mist"
        />
      </div>
      <div>
        <label className="block text-xs mb-1 text-mist-muted" htmlFor="claim-handle">
          Handle or link (optional)
        </label>
        <input
          id="claim-handle"
          type="text"
          maxLength={80}
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          className="w-full rounded-xl border border-night-600 bg-night-900 px-3 py-2 text-sm text-mist"
        />
      </div>
      <div>
        <label className="block text-xs mb-1 text-mist-muted" htmlFor="claim-message">
          Message (optional)
        </label>
        <textarea
          id="claim-message"
          rows={2}
          maxLength={800}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="w-full rounded-xl border border-night-600 bg-night-900 px-3 py-2 text-sm text-mist placeholder:text-mist-faint"
        />
      </div>

      {error ? <p className="text-xs text-rose-300">{error}</p> : null}

      <button
        type="submit"
        disabled={submitting}
        className="rounded-full bg-sky-400 px-4 py-2 text-xs font-medium text-night-950 hover:bg-sky-300 disabled:opacity-60"
      >
        {submitting ? 'Sending…' : 'Send claim'}
      </button>
    </form>
  )
}
