'use client'

import { useEffect, useRef, useState } from 'react'
import { confirmsDeletion } from '@/lib/account-confirmation'

async function errorMessage(response: Response): Promise<string> {
  const body = await response.json().catch(() => null)
  return typeof body?.error === 'string' ? body.error : "That didn't work. Try again."
}

export default function AccountDataSection({ email }: { email?: string | null }) {
  const [exporting, setExporting] = useState<'csv' | 'json' | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (confirming) inputRef.current?.focus()
  }, [confirming])

  const exportAs = async (format: 'csv' | 'json') => {
    setExporting(format)
    setExportError(null)
    try {
      const response = await fetch(`/api/account/export?format=${format}`, { credentials: 'include' })
      if (!response.ok) {
        setExportError(await errorMessage(response))
        return
      }
      const blob = await response.blob()
      const name = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? `fibi-saved-places.${format}`
      const href = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = href
      link.download = name
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(href), 1000)
    } catch {
      setExportError("That didn't work. Try again.")
    } finally {
      setExporting(null)
    }
  }

  const close = () => {
    if (deleting) return
    setConfirming(false)
    setTyped('')
    setDeleteError(null)
    triggerRef.current?.focus()
  }

  const confirmed = confirmsDeletion(typed, email)

  const deleteAccount = async () => {
    if (!confirmed || deleting) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const response = await fetch('/api/account/delete', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: typed }),
      })
      if (!response.ok) {
        setDeleteError(await errorMessage(response))
        setDeleting(false)
        return
      }
      window.location.replace('/')
    } catch {
      setDeleteError("That didn't work. Try again.")
      setDeleting(false)
    }
  }

  return (
    <>
      <div className="px-4 py-3 rounded-lg border border-gray-300">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium text-gray-900">Export my saved places</p>
            <p className="text-xs text-gray-500 mt-0.5">Download your places, plans and notes</p>
          </div>
          <div className="flex gap-2">
            {(['csv', 'json'] as const).map((format) => (
              <button
                key={format}
                type="button"
                onClick={() => void exportAs(format)}
                disabled={exporting !== null}
                aria-label={`Export my saved places as ${format.toUpperCase()}`}
                className="h-9 rounded-full border border-gray-300 px-4 text-sm font-medium text-gray-900 hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                {exporting === format ? 'Preparing…' : format.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        {exportError && (
          <p role="alert" className="mt-2 text-sm text-[color:var(--status-danger-fg)]">
            {exportError}
          </p>
        )}
      </div>

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setConfirming(true)}
        className="block w-full text-left px-4 py-3 rounded-lg border border-gray-300 hover:bg-gray-50 transition-colors"
      >
        <div className="font-medium text-[color:var(--status-danger-fg)]">Delete account</div>
        <div className="text-xs text-gray-500 mt-0.5">Permanently remove your account and everything in it</div>
      </button>

      {confirming && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) close()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close()
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onSubmit={(e) => {
              e.preventDefault()
              void deleteAccount()
            }}
          >
            <h2 id="delete-account-title" className="text-lg font-semibold text-gray-900">
              Delete your account?
            </h2>
            <p className="mt-2 text-sm text-gray-600 leading-relaxed">
              Your saved places, plans and photos will be removed for good. This can&apos;t be undone.
            </p>
            <label htmlFor="delete-account-confirm" className="mt-4 block text-sm font-medium text-gray-700">
              Type DELETE{email ? ' or your email address' : ''} to confirm
            </label>
            <input
              ref={inputRef}
              id="delete-account-confirm"
              type="text"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={deleting}
              className="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
            {deleteError && (
              <p role="alert" className="mt-2 text-sm text-[color:var(--status-danger-fg)]">
                {deleteError}
              </p>
            )}
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={close}
                disabled={deleting}
                className="flex-1 rounded-full border border-gray-300 px-4 py-2 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Keep my account
              </button>
              <button
                type="submit"
                disabled={!confirmed || deleting}
                className="flex-1 rounded-full bg-red-600 px-4 py-2 font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deleting ? 'Deleting…' : 'Delete account'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
