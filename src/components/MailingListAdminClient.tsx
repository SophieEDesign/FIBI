'use client'

import { useCallback, useEffect, useState } from 'react'
import SegmentActions from '@/components/admin/SegmentActions'
import { mailingListCampaignFor } from '@/lib/segment-campaign'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'

type Subscriber = {
  id: string
  email: string
  source: string
  status: string
  subscribed_at: string
  unsubscribed_at: string | null
  created_at: string
}

export default function MailingListAdminClient({
  embedded = false,
}: {
  embedded?: boolean
}) {
  const [rows, setRows] = useState<Subscriber[]>([])
  const [totals, setTotals] = useState({ subscribed: 0, unsubscribed: 0, pending: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<'subscribed' | 'pending' | 'unsubscribed' | 'all'>('subscribed')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      if (!headers.Authorization) {
        setError('Sign in again to view the mailing list.')
        setLoading(false)
        return
      }

      const params = new URLSearchParams()
      params.set('status', statusFilter)
      params.set('limit', '200')

      const res = await fetch(`/api/admin/emails/mailing-list?${params}`, {
        headers,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Could not load mailing list.')
        setLoading(false)
        return
      }

      setRows(Array.isArray(data.subscribers) ? data.subscribers : [])
      setTotals({
        subscribed: data.totals?.subscribed ?? 0,
        unsubscribed: data.totals?.unsubscribed ?? 0,
        pending: data.totals?.pending ?? 0,
      })
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {!embedded && (
            <>
              <h2 className="text-xl font-semibold tracking-tight text-[#17181A]">
                Website subscribers
              </h2>
              <p className="mt-1 text-sm text-[#5C574C]">
                Visitors who signed up for occasional product updates (no account needed).
              </p>
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-4 text-sm text-[#5C574C]">
          <span>
            <span className="font-medium text-[#17181A]">{totals.subscribed}</span> subscribed
          </span>
          <span>
            <span className="font-medium text-[#17181A]">{totals.pending}</span> pending
          </span>
          <span>
            <span className="font-medium text-[#17181A]">{totals.unsubscribed}</span> unsubscribed
          </span>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {(['subscribed', 'pending', 'unsubscribed', 'all'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setStatusFilter(value)}
            className={`h-9 rounded-full px-3.5 text-sm font-medium transition-colors ${
              statusFilter === value
                ? 'bg-[#E4F4FE] text-[#14639B]'
                : 'text-[#5C574C] hover:bg-[#F5F2EC]'
            }`}
          >
            {value.charAt(0).toUpperCase() + value.slice(1)}
          </button>
        ))}
      </div>

      <div className="mt-4">
        <SegmentActions
          exportUrl={`/api/admin/emails/contacts/export?tab=website&status=${statusFilter}`}
          campaign={mailingListCampaignFor(statusFilter)}
        />
      </div>

      {error && (
        <p className="mt-4 text-sm text-[#8A5A2B]" role="status">
          {error}
        </p>
      )}

      <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E5E5E5] bg-white">
        {loading ? (
          <p className="px-4 py-8 text-sm text-[#5C574C]">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="px-4 py-8 text-sm text-[#5C574C]">No subscribers in this view yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5E5E5] bg-[#FAFAF8] text-[12px] uppercase tracking-[0.08em] text-[#8A857A]">
              <tr>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Subscribed</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-[#F0EEE8] last:border-0">
                  <td className="px-4 py-3 text-[#17181A]">{row.email}</td>
                  <td className="px-4 py-3 text-[#5C574C]">{row.source}</td>
                  <td className="px-4 py-3 text-[#5C574C]">{row.status}</td>
                  <td className="px-4 py-3 text-[#5C574C]">
                    {row.subscribed_at && row.status !== 'pending'
                      ? new Date(row.subscribed_at).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
