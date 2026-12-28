'use client'

import { useCallback, useEffect, useState } from 'react'
import { coverForBoard } from '@/components/CollectionBoardCard'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'
import type { ApprovedDirectoryBoard } from '@/types/database'

type Props = {
  creating: boolean
  onChoose: (board: ApprovedDirectoryBoard) => void
  onCancel: () => void
}

export default function BoardDigestPicker({ creating, onChoose, onCancel }: Props) {
  const [boards, setBoards] = useState<ApprovedDirectoryBoard[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [q, setQ] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/emails/board-digest', { credentials: 'include', headers })
      if (!res.ok) throw new Error('load failed')
      const data = await res.json()
      setBoards(data.boards ?? [])
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const selected = boards.find((b) => b.id === selectedId) ?? null
  const needle = q.trim().toLowerCase()
  const shown = needle ? boards.filter((b) => b.name.toLowerCase().includes(needle)) : boards

  return (
    <section
      aria-labelledby="board-digest-picker-title"
      className="mb-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
    >
      <h2 id="board-digest-picker-title" className="text-base font-semibold text-gray-900">
        Choose a board
      </h2>
      <p className="mt-1 text-sm text-gray-600">This board will lead your board digest email.</p>

      {loading ? (
        <p className="mt-4 text-sm text-gray-500">Loading boards…</p>
      ) : failed ? (
        <p className="mt-4 text-sm text-red-600" role="alert">
          That didn&apos;t work.{' '}
          <button type="button" onClick={() => void load()} className="font-medium underline">
            Try again
          </button>
        </p>
      ) : boards.length === 0 ? (
        <p className="mt-4 text-sm text-gray-600">
          No boards to choose from yet. Boards appear here once they are approved for Discover.
        </p>
      ) : (
        <>
          {boards.length > 8 && (
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search boards…"
              aria-label="Search boards"
              className="mt-4 w-full rounded-full border border-gray-200 bg-white px-4 py-2 text-sm sm:max-w-xs"
            />
          )}
          <fieldset className="mt-4 max-h-96 min-w-0 overflow-y-auto p-0.5">
            <legend className="sr-only">Board</legend>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {shown.map((board) => {
                const checked = board.id === selectedId
                return (
                  <label
                    key={board.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#2E9EE8] ${
                      checked ? 'border-[#2E9EE8] bg-[#E4F4FE]' : 'border-gray-200 hover:bg-[#F7FBFE]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="board-digest-board"
                      value={board.id}
                      checked={checked}
                      onChange={() => setSelectedId(board.id)}
                      disabled={creating}
                      className="h-4 w-4 shrink-0 accent-[#2E9EE8]"
                    />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={coverForBoard(board)}
                      alt=""
                      loading="lazy"
                      className="h-12 w-16 shrink-0 rounded-lg bg-gray-100 object-cover"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-gray-900">{board.name}</span>
                      <span className="block text-xs text-gray-500">
                        {board.place_count} {board.place_count === 1 ? 'place' : 'places'}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
            {shown.length === 0 && <p className="text-sm text-gray-500">No boards match that search.</p>}
          </fieldset>
        </>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {boards.length > 0 && (
          <button
            type="button"
            onClick={() => selected && onChoose(selected)}
            disabled={!selected || creating}
            className="rounded-full bg-[#2E9EE8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1B80C7] disabled:opacity-50"
          >
            {creating ? 'Creating…' : 'Start from this board'}
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          disabled={creating}
          className="rounded-full px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </section>
  )
}
