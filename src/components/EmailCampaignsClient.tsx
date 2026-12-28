'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import BoardDigestPicker from '@/components/admin/BoardDigestPicker'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'
import { isPartlySent, isStuckSending } from '@/lib/campaign-options'

interface Campaign {
  id: string
  name: string
  template_slug: string
  status: string
  scheduled_at: string | null
  started_at: string | null
  completed_at: string | null
  audience_count: number
  sent_count: number
  opened_count: number
  clicked_count: number
  subject: string | null
  from_name: string | null
  created_at?: string
}

interface TemplateOption {
  slug: string
  name: string
  subject: string
}

type StatusFilter = 'all' | 'draft' | 'scheduled' | 'sent' | 'other'

function pct(n: number, d: number): string {
  if (d <= 0) return '—'
  return `${((n / d) * 100).toFixed(1)}%`
}

function formatCampaignDate(c: Campaign): string {
  const raw = c.completed_at || c.started_at || c.scheduled_at || c.created_at || null
  if (!raw) return '—'
  try {
    return new Date(raw).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return raw
  }
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'sent':
      return 'bg-emerald-100 text-emerald-800'
    case 'scheduled':
      return 'bg-sky-100 text-sky-800'
    case 'sending':
      return 'bg-amber-100 text-amber-800'
    case 'failed':
      return 'bg-red-100 text-red-800'
    case 'cancelled':
      return 'bg-gray-100 text-gray-600'
    default:
      return 'bg-gray-100 text-gray-700'
  }
}

export default function EmailCampaignsClient({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter()
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [templates, setTemplates] = useState<TemplateOption[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [q, setQ] = useState('')
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [copyingId, setCopyingId] = useState<string | null>(null)
  const [footerSet, setFooterSet] = useState(true)
  const [choosingBoard, setChoosingBoard] = useState(false)

  const refresh = useCallback(async () => {
    const headers = await getAdminAuthHeaders()
    const [cRes, tRes] = await Promise.all([
      fetch('/api/admin/emails/campaigns', { credentials: 'include', headers }),
      fetch('/api/admin/emails/templates', { credentials: 'include', headers }),
    ])
    if (!cRes.ok) {
      setError(cRes.status === 403 ? 'Access denied' : "That didn't work. Try again.")
      return
    }
    const cData = await cRes.json()
    setCampaigns(cData.campaigns ?? [])
    setFooterSet(cData.footer_address_set !== false)
    if (tRes.ok) {
      const tData = await tRes.json()
      setTemplates(
        (tData.templates ?? []).map((t: { slug: string; name: string; subject?: string }) => ({
          slug: t.slug,
          name: t.name,
          subject: t.subject ?? '',
        }))
      )
    }
  }, [])

  useEffect(() => {
    refresh().finally(() => setLoading(false))
  }, [refresh])

  const counts = useMemo(() => {
    const c = { all: campaigns.length, draft: 0, scheduled: 0, sent: 0, other: 0 }
    for (const row of campaigns) {
      if (row.status === 'draft' || row.status === 'failed') c.draft += 1
      else if (row.status === 'scheduled') c.scheduled += 1
      else if (row.status === 'sent' || row.status === 'sending') c.sent += 1
      else c.other += 1
    }
    return c
  }, [campaigns])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return campaigns.filter((c) => {
      if (statusFilter === 'draft' && !(c.status === 'draft' || c.status === 'failed')) return false
      if (statusFilter === 'scheduled' && c.status !== 'scheduled') return false
      if (statusFilter === 'sent' && !(c.status === 'sent' || c.status === 'sending')) return false
      if (statusFilter === 'other' && !['cancelled'].includes(c.status)) return false
      if (!needle) return true
      return (
        c.name.toLowerCase().includes(needle) ||
        (c.subject || '').toLowerCase().includes(needle) ||
        c.template_slug.toLowerCase().includes(needle)
      )
    })
  }, [campaigns, statusFilter, q])

  const createEmail = async (digestBoard?: { id: string; name: string }) => {
    setError(null)
    const template = templates[0]
    if (!template) {
      setError('Add a template first, then create an email.')
      return
    }
    setCreating(true)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/emails/campaigns', {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(digestBoard
            ? { name: `Board digest: ${digestBoard.name}`, start_from: 'board_digest', board_id: digestBoard.id }
            : { name: 'Untitled email', subject: template.subject || 'Untitled email' }),
          template_slug: template.slug,
          from_name: 'Sophie at FIBI',
          from_email: 'hello@fibi.world',
          status: 'draft',
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || "That didn't work. Try again.")
        return
      }
      const id = data.campaign?.id as string | undefined
      if (id) {
        router.push(`/app/admin/emails/campaigns/${id}`)
        return
      }
      await refresh()
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setCreating(false)
    }
  }

  const sendNow = async (c: Campaign) => {
    const id = c.id
    const resume = isPartlySent(c) || isStuckSending(c)
    const prompt = resume
      ? 'Resume sending to the people still waiting?'
      : 'Send this email now to the matched audience?'
    if (!window.confirm(prompt)) return
    setSendingId(id)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/emails/campaigns/${id}/send`, {
        method: 'POST',
        credentials: 'include',
        headers,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error || 'Send failed')
      }
      await refresh()
    } finally {
      setSendingId(null)
    }
  }

  const copyCampaign = async (id: string) => {
    setCopyingId(id)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/emails/campaigns/${id}/copy`, {
        method: 'POST',
        credentials: 'include',
        headers,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Could not copy')
        return
      }
      const newId = data.campaign?.id as string | undefined
      if (newId) router.push(`/app/admin/emails/campaigns/${newId}`)
      else await refresh()
    } finally {
      setCopyingId(null)
    }
  }

  if (loading) return <div className="text-sm text-gray-500">Loading emails…</div>

  const filters: { id: StatusFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'draft', label: 'Drafts', count: counts.draft },
    { id: 'scheduled', label: 'Scheduled', count: counts.scheduled },
    { id: 'sent', label: 'Sent', count: counts.sent },
  ]

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        {!embedded && (
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">Emails</h1>
            <p className="mt-1 text-sm text-gray-600">Create, preview, and send marketing emails.</p>
          </div>
        )}
        <div className={`flex flex-wrap gap-2 ${embedded ? 'ml-auto' : ''}`}>
          <button
            type="button"
            onClick={() => {
              setError(null)
              setChoosingBoard((open) => !open)
            }}
            aria-expanded={choosingBoard}
            disabled={creating}
            className="rounded-full border border-[#2E9EE8] px-4 py-2 text-sm font-medium text-[#1B80C7] hover:bg-[#E4F4FE] disabled:opacity-50"
          >
            Start from: Board digest
          </button>
          <button
            type="button"
            onClick={() => void createEmail()}
            disabled={creating}
            className="rounded-full bg-[#2E9EE8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1B80C7] disabled:opacity-50"
          >
            {creating && !choosingBoard ? 'Creating…' : 'Create email'}
          </button>
        </div>
      </div>

      {choosingBoard && (
        <BoardDigestPicker
          creating={creating}
          onChoose={(board) => void createEmail(board)}
          onCancel={() => setChoosingBoard(false)}
        />
      )}

      {!footerSet && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          Add your business name and postal address before sending emails.{' '}
          <Link href="/app/admin/settings" className="font-medium underline">
            Open Settings
          </Link>
        </p>
      )}

      {error && (
        <p className="mb-4 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1 rounded-full bg-gray-100 p-1">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                statusFilter === f.id
                  ? 'bg-white font-medium text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {f.label}
              <span className="ml-1.5 text-xs text-gray-400">{f.count}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search emails…"
          className="min-w-[200px] flex-1 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-100">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
                  Email
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
                  Updated
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
                  Delivered
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
                  Open rate
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
                  Click rate
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wide text-gray-500">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-14 text-center text-sm text-gray-500">
                    {campaigns.length === 0
                      ? 'No emails yet. Create one to start.'
                      : 'Nothing matches this filter.'}
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr
                    key={c.id}
                    className="cursor-pointer hover:bg-[#F7FBFE]"
                    onClick={() => router.push(`/app/admin/emails/campaigns/${c.id}`)}
                  >
                    <td className="px-5 py-4">
                      <Link
                        href={`/app/admin/emails/campaigns/${c.id}`}
                        className="font-medium text-gray-900 hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {c.name}
                      </Link>
                      <p className="mt-0.5 truncate text-sm text-gray-500">
                        {c.subject || 'No subject'}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${statusBadgeClass(c.status)}`}
                      >
                        {c.status}
                      </span>
                      {(isPartlySent(c) || isStuckSending(c)) && (
                        <p className="mt-1 whitespace-nowrap text-xs text-amber-800">
                          Partly sent: {c.sent_count} of {c.audience_count}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-sm text-gray-600">
                      {formatCampaignDate(c)}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-600">
                      {c.sent_count > 0
                        ? c.sent_count
                        : c.status === 'draft'
                          ? '—'
                          : '0'}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-600">
                      {c.sent_count > 0 ? pct(c.opened_count, c.sent_count) : '—'}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-600">
                      {c.sent_count > 0 ? pct(c.clicked_count, c.sent_count) : '—'}
                    </td>
                    <td
                      className="space-x-2 px-4 py-4 text-right text-sm"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Link
                        href={`/app/admin/emails/campaigns/${c.id}`}
                        className="text-gray-700 underline hover:text-gray-900"
                      >
                        Open
                      </Link>
                      <button
                        type="button"
                        onClick={() => copyCampaign(c.id)}
                        disabled={copyingId === c.id}
                        className="text-gray-700 underline hover:text-gray-900 disabled:opacity-50"
                      >
                        {copyingId === c.id ? 'Copying…' : 'Copy'}
                      </button>
                      {(c.status === 'draft' || c.status === 'scheduled' || c.status === 'failed' || isStuckSending(c)) && (
                        <button
                          type="button"
                          onClick={() => sendNow(c)}
                          disabled={sendingId === c.id || !footerSet}
                          className="text-gray-700 underline hover:text-gray-900 disabled:opacity-50"
                        >
                          {sendingId === c.id
                            ? 'Sending…'
                            : isPartlySent(c) || isStuckSending(c)
                              ? 'Resume sending'
                              : 'Send'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
