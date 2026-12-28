'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

type Status = 'idle' | 'loading' | 'done' | 'error' | 'invalid'

export default function MailingListConfirmClient() {
  const token = useSearchParams().get('token')?.trim() || ''
  const [status, setStatus] = useState<Status>(token ? 'idle' : 'invalid')

  const confirm = async () => {
    setStatus('loading')
    try {
      const res = await fetch('/api/mailing-list/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      setStatus(res.ok ? 'done' : res.status === 400 ? 'invalid' : 'error')
    } catch {
      setStatus('error')
    }
  }

  const heading =
    status === 'done' ? "You're on the list" : status === 'invalid' ? 'This link has expired' : 'Join the FIBI list'
  const body =
    status === 'done'
      ? "We'll be in touch when there's something useful."
      : status === 'invalid'
        ? 'It may already have been used. You can sign up again from the FIBI home page.'
        : 'Confirm to get occasional product updates and tips. You can unsubscribe anytime.'

  return (
    <div className="max-w-md w-full bg-[color:var(--bg-surface)] rounded-2xl shadow-sm p-8 text-center">
      <h1 className="text-xl font-semibold text-[color:var(--text-primary)] mb-2">{heading}</h1>
      <p className="text-[color:var(--text-secondary)] text-sm leading-relaxed mb-6">{body}</p>
      {status === 'error' && (
        <p className="mb-4 text-sm text-red-600" role="alert">
          That didn&apos;t work. Try again.
        </p>
      )}
      {status === 'done' || status === 'invalid' ? (
        <Link
          href="/"
          className="inline-block px-5 py-2.5 bg-accent text-[color:var(--accent-fg)] text-sm font-medium rounded-full hover:bg-accent-hover transition-colors"
        >
          Go to FIBI
        </Link>
      ) : (
        <button
          type="button"
          onClick={confirm}
          disabled={status === 'loading'}
          className="inline-block px-5 py-2.5 bg-accent text-[color:var(--accent-fg)] text-sm font-medium rounded-full hover:bg-accent-hover transition-colors disabled:opacity-50"
        >
          {status === 'loading' ? 'Confirming…' : 'Confirm my subscription'}
        </button>
      )}
    </div>
  )
}
