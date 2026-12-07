'use client'

import { useState } from 'react'
import Link from 'next/link'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { useAuth } from '@/lib/useAuth'
import type { ExperienceReportReason, ExperienceReportTargetType } from '@/types/database'

const REASON_OPTIONS: Array<{ value: ExperienceReportReason; label: string }> = [
  { value: 'outdated_price', label: 'Price or entry fee has changed' },
  { value: 'closed_or_cancelled', label: 'Closed or cancelled' },
  { value: 'wrong_location', label: 'Location or address needs updating' },
  { value: 'duplicate', label: 'Duplicate of another listing' },
  { value: 'licensing_or_attribution', label: 'Image credit or attribution issue' },
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'other', label: 'Something else' },
]

export default function ReportOrSuggestEditPanel({
  targetType,
  targetId,
  variant = 'dark',
}: {
  targetType: ExperienceReportTargetType
  targetId: string
  variant?: 'dark' | 'light'
}) {
  const { user } = useAuth()
  const signedIn = !!user && !isAnonymousUser(user)

  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<ExperienceReportReason>('outdated_price')
  const [details, setDetails] = useState('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isDark = variant === 'dark'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/experiences/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_type: targetType,
          target_id: targetId,
          reason,
          details,
          suggested_source_url: sourceUrl,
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
      <p className={`text-xs ${isDark ? 'text-sky-300' : 'text-sky-700'}`}>
        Thank you. Our team will check this update.
      </p>
    )
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`text-xs underline underline-offset-4 transition-colors ${
          isDark
            ? 'text-mist-faint hover:text-mist'
            : 'text-fibi-muted hover:text-fibi-text-primary'
        }`}
      >
        {targetType === 'experience'
          ? 'Spot an outdated detail? Suggest a correction'
          : 'Report an issue with this collection'}
      </button>
    )
  }

  if (!signedIn) {
    return (
      <div
        className={`rounded-xl border p-4 text-xs space-y-2 ${
          isDark
            ? 'border-night-700 bg-night-800/80 text-mist-muted'
            : 'border-gray-200 bg-white text-gray-600'
        }`}
      >
        <p>Sign in to send a correction or report an issue.</p>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className={`font-medium ${isDark ? 'text-sky-300 hover:text-sky-200' : 'text-sky-700 hover:underline'}`}
          >
            Sign in
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className={isDark ? 'text-mist-faint hover:text-mist' : 'text-gray-500 hover:text-gray-800'}
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-2xl border p-4 space-y-3 text-sm ${
        isDark
          ? 'border-night-700 bg-night-800/90 text-mist'
          : 'border-gray-200 bg-white text-gray-800'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-sm">
          {targetType === 'experience' ? 'Suggest a correction' : 'Report this collection'}
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className={`text-xs ${isDark ? 'text-mist-faint hover:text-mist' : 'text-gray-500 hover:text-gray-800'}`}
        >
          Close
        </button>
      </div>

      <div>
        <label className={`block text-xs mb-1 ${isDark ? 'text-mist-muted' : 'text-gray-600'}`}>
          What needs checking?
        </label>
        <select
          value={reason}
          onChange={(e) => setReason(e.target.value as ExperienceReportReason)}
          className={`w-full rounded-xl border px-3 py-2 text-sm ${
            isDark
              ? 'border-night-600 bg-night-900 text-mist'
              : 'border-gray-200 bg-gray-50 text-gray-900'
          }`}
        >
          {REASON_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className={`block text-xs mb-1 ${isDark ? 'text-mist-muted' : 'text-gray-600'}`}>
          Details (optional)
        </label>
        <textarea
          rows={2}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="For example: adult entry is now £18 on the official ticket page."
          className={`w-full rounded-xl border px-3 py-2 text-sm ${
            isDark
              ? 'border-night-600 bg-night-900 text-mist placeholder:text-mist-faint'
              : 'border-gray-200 bg-gray-50 text-gray-900 placeholder:text-gray-400'
          }`}
        />
      </div>

      {targetType === 'experience' && (
        <div>
          <label className={`block text-xs mb-1 ${isDark ? 'text-mist-muted' : 'text-gray-600'}`}>
            Official link to check (optional)
          </label>
          <input
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://..."
            className={`w-full rounded-xl border px-3 py-2 text-sm ${
              isDark
                ? 'border-night-600 bg-night-900 text-mist placeholder:text-mist-faint'
                : 'border-gray-200 bg-gray-50 text-gray-900 placeholder:text-gray-400'
            }`}
          />
        </div>
      )}

      {error ? (
        <p className={`text-xs ${isDark ? 'text-rose-300' : 'text-red-600'}`}>{error}</p>
      ) : null}

      <div className="flex items-center gap-2 pt-1">
        <button
          type="submit"
          disabled={submitting}
          className={`rounded-full px-4 py-2 text-xs font-medium transition-colors disabled:opacity-60 ${
            isDark
              ? 'bg-sky-400 text-night-950 hover:bg-sky-300'
              : 'bg-accent text-white hover:opacity-95'
          }`}
        >
          {submitting ? 'Sending…' : 'Send note'}
        </button>
      </div>
    </form>
  )
}
