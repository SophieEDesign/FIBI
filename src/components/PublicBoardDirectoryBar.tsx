'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import type { BoardDirectoryStatus, Itinerary } from '@/types/database'

const STATUS_BADGE: Record<BoardDirectoryStatus, { label: string; tone: string }> = {
  unlisted: {
    label: 'Unlisted link only',
    tone: 'bg-gray-100 text-gray-700',
  },
  pending_review: {
    label: 'In review for Collections',
    tone: 'bg-amber-50 text-amber-800',
  },
  approved: {
    label: 'Listed in Collections',
    tone: 'bg-emerald-50 text-emerald-800',
  },
  rejected: {
    label: 'Not listed in Collections',
    tone: 'bg-rose-50 text-rose-700',
  },
}

export default function PublicBoardDirectoryBar({
  itinerary,
  boardUrl,
  onUpdated,
}: {
  itinerary: Itinerary
  boardUrl: string | null
  onUpdated: (patch: Partial<Itinerary>) => void
}) {
  const [open, setOpen] = useState(false)
  const [description, setDescription] = useState(itinerary.public_description || '')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    setDescription(itinerary.public_description || '')
    setMessage(null)
  }, [itinerary.id, itinerary.public_description])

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
    <div className="mt-3 rounded-2xl border border-[color:var(--border-subtle)] bg-white px-4 py-3 text-xs text-secondary space-y-3">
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
              className="text-accent hover:underline"
            >
              Open public board
            </a>
          ) : null}
          {status === 'approved' ? (
            <Link href="/collections" className="text-accent hover:underline">
              View Collections
            </Link>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="font-medium text-charcoal hover:text-accent"
        >
          {open ? 'Hide collection settings' : 'Public collection settings'}
        </button>
      </div>

      {open ? (
        <div className="border-t border-[color:var(--border-subtle)] pt-3 space-y-3">
          <p className="text-xs text-secondary">
            Direct link sharing stays active either way. Submitting to{' '}
            <Link href="/collections" className="text-accent hover:underline">
              Collections
            </Link>{' '}
            lists your board publicly once reviewed — personal notes, screenshots, and costs are never shown.
          </p>

          <div>
            <label className="block text-xs font-medium text-charcoal mb-1">
              Public introduction (optional, separate from private notes)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="A short note on who this trip suits or when to go."
              className="w-full rounded-xl border border-[color:var(--border-default)] bg-[color:var(--bg-inset)] px-3 py-2 text-sm text-charcoal"
            />
          </div>

          {itinerary.directory_moderation_note && status === 'rejected' ? (
            <p className="text-xs text-rose-700">
              Editor note: {itinerary.directory_moderation_note}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveSettings()}
              className="rounded-full border border-[color:var(--border-default)] bg-white px-3.5 py-1.5 text-xs font-medium text-charcoal hover:bg-gray-50 disabled:opacity-50"
            >
              Save note
            </button>

            {status === 'unlisted' || status === 'rejected' ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveSettings('pending_review')}
                className="rounded-full bg-accent px-4 py-1.5 text-xs font-medium text-white hover:opacity-95 disabled:opacity-50"
              >
                Submit to public collections
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveSettings('unlisted')}
                className="rounded-full border border-[color:var(--border-default)] bg-white px-3.5 py-1.5 text-xs font-medium text-secondary hover:text-charcoal disabled:opacity-50"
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
