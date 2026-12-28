'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'

type CollectionDef = { slug: string; name: string; description: string }
type CollectionRow = {
  id: string
  name: string
  public_slug: string | null
  public_description: string | null
  directory_status: string
  directory_featured: boolean
  published_at: string | null
}

export default function AdminCollectionsPage() {
  const [defs, setDefs] = useState<CollectionDef[]>([])
  const [collections, setCollections] = useState<CollectionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/collections', { credentials: 'include', headers })
      if (!res.ok) throw new Error('Failed to load collections')
      const data = await res.json()
      setDefs(data.definitions || [])
      setCollections(data.collections || [])
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const seedAll = async () => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/collections', {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ seedAll: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Seeding failed')
      const ok = (data.results || []).filter((r: { status: string }) => r.status === 'ok').length
      setMessage(`Seeded ${ok} collections as unlisted. Approve them when the places look right.`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setBusy(false)
    }
  }

  const seedOne = async (slug: string) => {
    setBusyId(slug)
    setError(null)
    setMessage(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/collections', {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Seeding failed')
      const result = (data.results || [])[0]
      setMessage(
        result?.status === 'ok'
          ? `Updated “${slug}” with ${result.memberCount ?? 0} places (still unlisted).`
          : `Could not seed “${slug}”.`
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setBusyId(null)
    }
  }

  const setDirectoryStatus = async (
    id: string,
    directory_status: 'approved' | 'unlisted' | 'rejected',
    directory_featured = false
  ) => {
    setBusyId(id)
    setError(null)
    setMessage(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/moderation/boards/${id}`, {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ directory_status, directory_featured }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Update failed')
      setMessage(
        directory_status === 'approved'
          ? directory_featured
            ? 'Approved and featured on For you.'
            : 'Approved for For you.'
          : directory_status === 'unlisted'
            ? 'Returned to unlisted.'
            : 'Removed from For you.'
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setBusyId(null)
    }
  }

  const statusLabel = (status: string) => {
    if (status === 'approved') return 'Live on For you'
    if (status === 'unlisted') return 'Unlisted'
    if (status === 'pending_review') return 'In review'
    if (status === 'rejected') return 'Rejected'
    return status
  }

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-[#17181A]">Collections</h1>
            <p className="mt-1 text-sm text-[#5C574C]">
              Ready-made boards for For you. Seed from experiences, then approve when they are ready.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/collections"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-[#2E9EE8] px-4 py-2 text-sm font-medium text-[#2E9EE8] hover:bg-[#2E9EE8]/10"
            >
              View For you
            </Link>
            <button
              type="button"
              onClick={() => void seedAll()}
              disabled={busy || loading}
              className="rounded-full bg-[#2E9EE8] px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
            >
              {busy ? 'Seeding…' : 'Seed all collections'}
            </button>
          </div>
        </div>

        {message ? <p className="mb-4 text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="mb-4 text-sm text-[#9C3226]">{error}</p> : null}

        {loading ? (
          <p className="text-sm text-[#5C574C]">Loading…</p>
        ) : (
          <ul className="space-y-4">
            {defs.map((def) => {
              const existing = collections.find((c) => c.public_slug === def.slug)
              const rowBusy = busyId === def.slug || (existing ? busyId === existing.id : false)
              return (
                <li
                  key={def.slug}
                  className="rounded-[14px] border border-[#E5E5E5] bg-white p-5 space-y-3"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-[#17181A]">{def.name}</h2>
                      <p className="mt-1 text-sm text-[#5C574C]">{def.description}</p>
                      <p className="mt-2 text-xs text-[#8A857A]">/{def.slug}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#F5F2EC] px-3 py-1 text-xs font-medium text-[#5C574C]">
                      {existing ? statusLabel(existing.directory_status) : 'Not created yet'}
                      {existing?.directory_featured ? ' · Featured' : ''}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy || rowBusy}
                      onClick={() => void seedOne(def.slug)}
                      className="rounded-full border border-[#E5E5E5] px-3.5 py-2 text-xs font-medium text-[#5C574C] hover:bg-[#F5F2EC] disabled:opacity-50"
                    >
                      {existing ? 'Re-seed places' : 'Create & seed'}
                    </button>

                    {existing?.public_slug ? (
                      <Link
                        href={`/board/${existing.public_slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full border border-[#E5E5E5] px-3.5 py-2 text-xs font-medium text-[#14639B] hover:bg-[#E4F4FE]"
                      >
                        Preview board
                      </Link>
                    ) : null}

                    {existing && existing.directory_status !== 'approved' ? (
                      <>
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => void setDirectoryStatus(existing.id, 'approved', false)}
                          className="rounded-full bg-[#14639B] px-3.5 py-2 text-xs font-medium text-white hover:opacity-95 disabled:opacity-50"
                        >
                          Approve for For you
                        </button>
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => void setDirectoryStatus(existing.id, 'approved', true)}
                          className="rounded-full border border-[#14639B] bg-[#E4F4FE] px-3.5 py-2 text-xs font-medium text-[#14639B] disabled:opacity-50"
                        >
                          Approve & feature
                        </button>
                      </>
                    ) : null}

                    {existing?.directory_status === 'approved' ? (
                      <button
                        type="button"
                        disabled={rowBusy}
                        onClick={() => void setDirectoryStatus(existing.id, 'unlisted', false)}
                        className="rounded-full border border-[#E5E5E5] px-3.5 py-2 text-xs font-medium text-[#5C574C] hover:bg-[#F5F2EC] disabled:opacity-50"
                      >
                        Return to unlisted
                      </button>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <p className="mt-8 text-sm text-[#5C574C]">
          Community boards submitted by travellers still go through{' '}
          <Link href="/app/admin/moderation" className="text-[#2E9EE8] hover:underline">
            Moderation
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
