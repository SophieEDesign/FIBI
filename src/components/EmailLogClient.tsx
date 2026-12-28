'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { DeliverySyncWarning } from '@/components/admin/EmailSafetyBanners'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'

interface LogEntry {
  id: string
  user_id: string | null
  recipient_email: string | null
  recipient_name: string | null
  template_slug: string
  automation_id: string | null
  campaign_id: string | null
  sent_at: string
  status: string
  resend_email_id: string | null
  opened_at: string | null
  bounced_at: string | null
  complained_at?: string | null
  delivered_at?: string | null
  unsubscribed_at: string | null
  clicks: number
  error_detail?: string | null
}

function recipientLabel(row: LogEntry): { primary: string; secondary: string | null } {
  const email = row.recipient_email?.trim() || null
  const name = row.recipient_name?.trim() || null
  if (name && email) return { primary: name, secondary: email }
  if (email) return { primary: email, secondary: row.user_id ? null : 'Mailing list' }
  if (name) return { primary: name, secondary: null }
  return { primary: 'Unknown recipient', secondary: null }
}

interface Stats {
  window_days: number
  sent: number
  opened: number
  clicked: number
  bounced: number
  unsubscribed: number
  open_rate: number | null
  click_rate: number | null
  bounce_rate: number | null
  unsub_rate: number | null
}

function pct(rate: number | null): string {
  if (rate == null) return '—'
  return `${(rate * 100).toFixed(1)}%`
}

function outcomeLabel(row: LogEntry): string {
  if (row.status === 'failed') return 'Failed'
  if (row.bounced_at) return 'Bounced'
  if (row.complained_at) return 'Marked as spam'
  if (row.unsubscribed_at) return 'Unsubscribed'
  if (row.clicks > 0) return 'Clicked'
  if (row.opened_at) return 'Opened'
  if (row.delivered_at) return 'Delivered'
  return 'Sent'
}

type OutcomeFilter = 'all' | 'opened' | 'bounced' | 'unsubscribed' | 'failed'

export default function EmailLogClient({ embedded = false }: { embedded?: boolean }) {
  const [syncOk, setSyncOk] = useState(true)
  const searchParams = useSearchParams()
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [total, setTotal] = useState(0)
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [templateFilter, setTemplateFilter] = useState('')
  const [campaignFilter, setCampaignFilter] = useState('')
  const [automationFilter, setAutomationFilter] = useState('')
  const [userFilter, setUserFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'sent' | 'failed'>('all')
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>('all')
  const [page, setPage] = useState(0)
  const limit = 50

  useEffect(() => {
    const template = searchParams.get('template_slug')
    const campaign = searchParams.get('campaign_id')
    const automation = searchParams.get('automation_id')
    const user = searchParams.get('user_id')
    if (template) setTemplateFilter(template)
    if (campaign) setCampaignFilter(campaign)
    if (automation) setAutomationFilter(automation)
    if (user) setUserFilter(user)
  }, [searchParams])

  const fetchLog = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const params = new URLSearchParams()
      params.set('limit', String(limit))
      params.set('offset', String(page * limit))
      if (templateFilter.trim()) params.set('template_slug', templateFilter.trim())
      if (campaignFilter.trim()) params.set('campaign_id', campaignFilter.trim())
      if (automationFilter.trim()) params.set('automation_id', automationFilter.trim())
      if (userFilter.trim()) params.set('user_id', userFilter.trim())
      if (statusFilter !== 'all') params.set('status', statusFilter)
      if (outcomeFilter === 'failed') params.set('status', 'failed')
      else if (outcomeFilter !== 'all') params.set('outcome', outcomeFilter)
      const res = await fetch(`/api/admin/emails/log?${params.toString()}`, {
        credentials: 'include',
        headers,
      })
      if (!res.ok) {
        setError(res.status === 403 ? 'Access denied' : 'Failed to load email activity')
        return
      }
      const data = await res.json()
      setLogs(data.logs ?? [])
      setSyncOk(data.delivery_sync_ok !== false)
      setTotal(data.total ?? 0)
      setStats(data.stats ?? null)
    } catch {
      setError('Failed to load email activity')
    } finally {
      setLoading(false)
    }
  }, [
    page,
    templateFilter,
    campaignFilter,
    automationFilter,
    userFilter,
    statusFilter,
    outcomeFilter,
  ])

  useEffect(() => {
    fetchLog()
  }, [fetchLog])

  const formatDate = (s: string | null) => {
    if (!s) return '—'
    try {
      return new Date(s).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })
    } catch {
      return s
    }
  }

  return (
    <div>
      {!embedded && (
        <>
          <h1 className="mb-2 text-2xl font-semibold text-[#17181A]">Email activity</h1>
          <p className="mb-6 text-sm text-[#5C574C]">
            Every send lands here — campaigns, automations, and one-offs. Filter by template,
            campaign, or outcome.
          </p>
        </>
      )}

      {stats && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Open rate', pct(stats.open_rate), `${stats.opened} / ${stats.sent}`],
            ['Click rate', pct(stats.click_rate), `${stats.clicked} clicks`],
            ['Bounce rate', pct(stats.bounce_rate), `${stats.bounced} bounced`],
            ['Unsub rate', pct(stats.unsub_rate), `${stats.unsubscribed} unsubscribed`],
          ].map(([label, value, sub]) => (
            <div
              key={label}
              className="rounded-[14px] border border-[#E5E5E5] bg-white p-4 shadow-[0_1px_2px_rgba(26,26,24,0.06)]"
            >
              <p className="text-xs text-[#8A857A]">
                {label} ({stats.window_days}d)
              </p>
              <p className="text-lg font-semibold text-[#17181A]">{value}</p>
              <p className="text-xs text-[#8A857A]">{sub}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={templateFilter}
          onChange={(e) => {
            setTemplateFilter(e.target.value)
            setPage(0)
          }}
          placeholder="Template slug"
          className="w-40 rounded-full border border-[#E5E5E5] px-3 py-1.5 text-sm"
        />
        <input
          type="text"
          value={campaignFilter}
          onChange={(e) => {
            setCampaignFilter(e.target.value)
            setPage(0)
          }}
          placeholder="Campaign id"
          className="w-40 rounded-full border border-[#E5E5E5] px-3 py-1.5 text-sm"
        />
        <input
          type="text"
          value={automationFilter}
          onChange={(e) => {
            setAutomationFilter(e.target.value)
            setPage(0)
          }}
          placeholder="Automation id"
          className="w-40 rounded-full border border-[#E5E5E5] px-3 py-1.5 text-sm"
        />
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['all', 'All'],
              ['opened', 'Opened'],
              ['bounced', 'Bounced'],
              ['unsubscribed', 'Unsub'],
              ['failed', 'Failed'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setOutcomeFilter(id)
                setStatusFilter(id === 'failed' ? 'failed' : 'all')
                setPage(0)
              }}
              className={`rounded-full px-3 py-1.5 text-sm transition-colors duration-[130ms] ${
                outcomeFilter === id
                  ? 'bg-[#E4F4FE] font-medium text-[#14639B]'
                  : 'bg-white text-[#5C574C] border border-[#E5E5E5]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => fetchLog()}
          disabled={loading}
          className="rounded-full border border-[#E5E5E5] bg-white px-3 py-1.5 text-sm disabled:opacity-50"
        >
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {!syncOk && <DeliverySyncWarning />}

      {error && (
        <p className="mb-4 text-sm text-[#9C3226]" role="alert">
          {error}
        </p>
      )}

      {loading && logs.length === 0 ? (
        <div className="text-[#8A857A]">Loading…</div>
      ) : (
        <div className="overflow-hidden rounded-[14px] border border-[#E5E5E5] bg-white shadow-[0_1px_2px_rgba(26,26,24,0.06)]">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E5E5E5]">
              <thead className="bg-[#F5F2EC]">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[#8A857A]">
                    Recipient
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[#8A857A]">
                    Template
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[#8A857A]">Sent</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[#8A857A]">
                    Outcome
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-4 text-center text-[#8A857A]">
                      No emails in activity yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((row) => {
                    const failed = row.status === 'failed' || !!row.bounced_at
                    const label = recipientLabel(row)
                    return (
                      <tr
                        key={row.id}
                        className={failed ? 'bg-[#FBE7E5]/60' : 'hover:bg-[#FAF8F3]'}
                      >
                        <td className="px-4 py-3 text-sm text-[#17181A]">
                          <div>
                            {row.user_id ? (
                              <Link
                                href={`/app/admin/people/${row.user_id}`}
                                className="font-medium underline hover:text-[#14639B]"
                              >
                                {label.primary}
                              </Link>
                            ) : (
                              <p className="font-medium">{label.primary}</p>
                            )}
                            {label.secondary ? (
                              <p className="text-xs text-[#8A857A]">{label.secondary}</p>
                            ) : null}
                            {(row.campaign_id || row.automation_id) && (
                              <p className="text-xs text-[#8A857A] mt-0.5">
                                {row.campaign_id
                                  ? `Campaign ${row.campaign_id.slice(0, 8)}…`
                                  : null}
                                {row.automation_id
                                  ? `Automation ${row.automation_id.slice(0, 8)}…`
                                  : null}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-sm text-[#5C574C]">
                          {row.template_slug}
                        </td>
                        <td className="px-4 py-3 text-sm text-[#5C574C]">
                          {formatDate(row.sent_at)}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          <span
                            className={
                              failed ? 'font-medium text-[#9C3226]' : 'text-[#17181A]'
                            }
                          >
                            {outcomeLabel(row)}
                          </span>
                          {row.error_detail ? (
                            <p
                              className="mt-0.5 max-w-xs truncate text-xs text-[#9C3226]"
                              title={row.error_detail}
                            >
                              {row.error_detail}
                            </p>
                          ) : null}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
          {total > limit && (
            <div className="flex items-center justify-between border-t border-[#E5E5E5] px-6 py-3 text-sm text-[#5C574C]">
              <span>
                {page * limit + 1}–{Math.min((page + 1) * limit, total)} of {total}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0 || loading}
                  className="disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={(page + 1) * limit >= total || loading}
                  className="disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
