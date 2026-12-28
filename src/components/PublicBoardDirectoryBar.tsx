'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import type { BoardDirectoryStatus, Itinerary } from '@/types/database'

export const STATUS_BADGE: Record<BoardDirectoryStatus, { label: string; tone: string }> = {
  unlisted: {
    label: 'Unlisted link only',
    tone: 'bg-[color:var(--bg-inset)] text-secondary',
  },
  pending_review: {
    label: 'In review for Collections',
    tone: 'bg-[color:var(--status-warn-bg)] text-[color:var(--status-warn-fg)]',
  },
  approved: {
    label: 'Listed in Collections',
    tone: 'bg-[color:var(--status-success-bg)] text-[color:var(--status-success-fg)]',
  },
  rejected: {
    label: 'Not listed in Collections',
    tone: 'bg-[color:var(--status-danger-bg)] text-[color:var(--status-danger-fg)]',
  },
}

export default function PublicBoardDirectoryBar({
  itinerary,
  boardUrl,
  onUpdated,
  defaultOpen = false,
}: {
  itinerary: Itinerary
  boardUrl: string | null
  onUpdated: (patch: Partial<Itinerary>) => void
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const [description, setDescription] = useState(itinerary.public_description || '')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const savedDescription = itinerary.public_description || ''
  useEffect(() => {
    setDescription(savedDescription)
  }, [itinerary.id, savedDescription])

  useEffect(() => {
    setMessage(null)
  }, [itinerary.id])

  const status: BoardDirectoryStatus = itinerary.directory_status || 'unlisted'
  const badge = STATUS_BADGE[status] ?? STATUS_BADGE.unlisted

  const saveSettings = async (nextDirectoryStatus?: 'pending_review' | 'unlisted') => {
    setSaving(true)
    setMessage(null)
    try {
      const supabase = createClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()
      const headers: HeadersInit = { 'Content-Type': 'application/json' }
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`
      }
      const res = await fetch(`/api/itinerary/${itinerary.id}/publish`, {
        method: 'PATCH',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          public_description: description,
          ...(nextDirectoryStatus ? { directory_status: nextDirectoryStatus } : {}),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || "That didn't work. Try again.")
      }
      onUpdated({
        public_description: data.public_description ?? null,
        directory_status: data.directory_status ?? status,
        directory_submitted_at: data.directory_submitted_at ?? itinerary.directory_submitted_at,
      })
      setMessage(
        nextDirectoryStatus === 'pending_review'
          ? 'Sent for editorial review.'
          : nextDirectoryStatus === 'unlisted'
            ? 'Kept as unlisted link only.'
            : 'Saved.'
      )
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-3 rounded-2xl border border-[color:var(--border-subtle)] bg-[color:var(--surface-card)] px-4 py-3 text-xs text-secondary space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 font-medium ${badge.tone}`}>
            {badge.label}
          </span>
          {boardUrl ? (
            <a
              href={boardUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[color:var(--text-link)] hover:underline"
            >
              Open public board
            </a>
          ) : null}
          {status === 'approved' ? (
            <Link href="/collections" className="text-[color:var(--text-link)] hover:underline">
              View Collections
            </Link>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="min-h-11 font-medium text-[color:var(--text-primary)] hover:text-accent"
        >
          {open ? 'Hide collection settings' : 'Public collection settings'}
        </button>
      </div>

      {open ? (
        <div className="border-t border-[color:var(--border-subtle)] pt-3 space-y-3">
          <p className="text-xs text-secondary">
            Direct link sharing stays active either way. Submitting to{' '}
            <Link href="/collections" className="text-[color:var(--text-link)] hover:underline">
              Collections
            </Link>{' '}
            lists your board publicly once reviewed — personal notes, screenshots, and costs are never shown.
          </p>

          <div>
            <label className="block text-xs font-medium text-[color:var(--text-primary)] mb-1">
              Public introduction (optional, separate from private notes)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="A short note on who this trip suits or when to go."
              className="w-full rounded-xl border border-[color:var(--border-default)] bg-[color:var(--bg-inset)] px-3 py-2 text-sm text-[color:var(--text-primary)]"
            />
          </div>

          {itinerary.directory_moderation_note && status === 'rejected' ? (
            <p className="text-xs text-[color:var(--status-danger-fg)]">
              Editor note: {itinerary.directory_moderation_note}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveSettings()}
              className="rounded-full border border-[color:var(--border-default)] min-h-11 bg-[color:var(--surface-card)] px-3.5 py-1.5 text-xs font-medium text-[color:var(--text-primary)] hover:bg-[color:var(--surface-card-hover)] disabled:opacity-50"
            >
              Save note
            </button>

            {status === 'unlisted' || status === 'rejected' ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveSettings('pending_review')}
                className="min-h-11 rounded-full bg-accent px-4 py-1.5 text-xs font-medium text-[color:var(--accent-fg)] hover:opacity-95 disabled:opacity-50"
              >
                Submit to public collections
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveSettings('unlisted')}
                className="rounded-full border border-[color:var(--border-default)] min-h-11 bg-[color:var(--surface-card)] px-3.5 py-1.5 text-xs font-medium text-secondary hover:text-[color:var(--text-primary)] disabled:opacity-50"
              >
                Keep as unlisted link only
              </button>
            )}

            {message ? <span className="text-xs text-secondary">{message}</span> : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
