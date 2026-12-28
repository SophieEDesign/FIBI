'use client'

import { useEffect, useState } from 'react'
import { ADMIN_CARD, AdminFetchError, adminFetch, BTN_PRIMARY, BTN_SECONDARY, errorText, formatDay, TEXTAREA } from '@/components/admin/admin-ui'

type Note = { id: string; note: string; created_at: string; updated_at: string }

export default function PersonNotes({ endpoint, bare = false }: { endpoint: string; bare?: boolean }) {
  const [notes, setNotes] = useState<Note[]>([])
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<{ id: string; note: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    let live = true
    adminFetch<{ notes: Note[] }>(endpoint)
      .then((data) => live && setNotes(data.notes ?? []))
      .catch((err) => {
        if (!live) return
        setUnavailable(err instanceof AdminFetchError && err.schemaMissing)
        setError(errorText(err))
      })
    return () => {
      live = false
    }
  }, [endpoint])

  const run = async (task: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await task()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const add = () =>
    run(async () => {
      const { note } = await adminFetch<{ note: Note }>(endpoint, 'POST', { note: draft })
      setNotes((prev) => [note, ...prev])
      setDraft('')
    })

  const save = () =>
    run(async () => {
      if (!editing) return
      const { note } = await adminFetch<{ note: Note }>(endpoint, 'PATCH', editing)
      setNotes((prev) => prev.map((n) => (n.id === note.id ? note : n)))
      setEditing(null)
    })

  const remove = (id: string) => {
    if (!window.confirm('Delete this note?')) return
    void run(async () => {
      await adminFetch(endpoint, 'DELETE', { id })
      setNotes((prev) => prev.filter((n) => n.id !== id))
    })
  }

  return (
    <section className={bare ? '' : ADMIN_CARD}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h2 className={bare ? 'text-sm font-semibold text-[#17181A]' : 'text-base font-semibold text-[#17181A]'}>
          Private notes
        </h2>
        <span className="text-xs text-[#8A857A]">Only visible to admins</span>
      </div>
      {!unavailable && (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (draft.trim()) void add()
          }}
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={4000}
            rows={2}
            placeholder="Write a note"
            aria-label="New private note"
            className={TEXTAREA}
          />
          <button type="submit" disabled={busy || !draft.trim()} className={BTN_PRIMARY}>
            Add note
          </button>
        </form>
      )}
      {error && (
        <p className="mt-2 text-xs text-[#9C3226]" role="alert">
          {error}
        </p>
      )}
      {notes.length > 0 && (
        <ul className="mt-4 divide-y divide-[#E5E5E5]">
          {notes.map((n) => (
            <li key={n.id} className="py-3">
              {editing?.id === n.id ? (
                <div className="space-y-2">
                  <textarea
                    value={editing.note}
                    onChange={(e) => setEditing({ id: n.id, note: e.target.value })}
                    maxLength={4000}
                    rows={3}
                    aria-label="Edit private note"
                    className={TEXTAREA}
                  />
                  <div className="flex gap-2">
                    <button type="button" onClick={save} disabled={busy || !editing.note.trim()} className={BTN_PRIMARY}>
                      Save
                    </button>
                    <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="whitespace-pre-wrap break-words text-sm text-[#17181A]">{n.note}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#8A857A]">
                    <span>{formatDay(n.updated_at || n.created_at)}</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setEditing({ id: n.id, note: n.note })}
                      className="text-[#14639B] hover:underline"
                    >
                      Edit
                    </button>
                    <button type="button" disabled={busy} onClick={() => remove(n.id)} className="text-[#9C3226] hover:underline">
                      Delete
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
