'use client'

import { useCallback, useEffect, useState, type ComponentType } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import SegmentActions from '@/components/admin/SegmentActions'
import ConsentIndicator from '@/components/admin/ConsentIndicator'
import { segmentCampaignFor } from '@/lib/segment-campaign'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'
import {
  PERSON_STATE_LABELS,
  type AdminPersonRow,
  type PersonLifecycleState,
} from '@/lib/admin-metrics'

const STATES: Array<PersonLifecycleState | ''> = [
  '',
  'awaiting_confirmation',
  'confirmed_no_save',
  'activated',
  'dormant',
]

function formatDate(iso: string | null) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return '—'
  }
}

type Tab = 'accounts' | 'website'
type OptInFilter = '' | '1' | '0' | 'unrecorded'

export default function EmailContactsClient({
  embedded = false,
}: {
  embedded?: boolean
}) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('tab') === 'website'
      ? 'website'
      : 'accounts'
  )
  const [users, setUsers] = useState<AdminPersonRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [state, setState] = useState<PersonLifecycleState | ''>('')
  const [optIn, setOptIn] = useState<OptInFilter>('')
  const [page, setPage] = useState(0)
  const limit = 50

  const fetchPeople = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const params = new URLSearchParams()
      params.set('limit', String(limit))
      params.set('offset', String(page * limit))
      if (q.trim()) params.set('q', q.trim())
      if (state) params.set('state', state)
      if (optIn === 'unrecorded') params.set('view', 'consent_unrecorded')
      else if (optIn) params.set('marketing_opt_in', optIn)
      const res = await fetch(`/api/admin/users?${params}`, {
        credentials: 'include',
        headers,
      })
      if (!res.ok) {
        setError(res.status === 403 ? 'Access denied' : "That didn't work. Try again.")
        return
      }
      const data = await res.json()
      setUsers(data.users ?? [])
      setTotal(data.total ?? 0)
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setLoading(false)
    }
  }, [page, q, state, optIn])

  useEffect(() => {
    if (tab === 'accounts') void fetchPeople()
  }, [fetchPeople, tab])

  const totalPages = Math.max(1, Math.ceil(total / limit))

  const marketingOptIn = optIn === '1' ? true : optIn === '0' ? false : null
  const view = optIn === 'unrecorded' ? 'consent_unrecorded' : 'all'
  const exportParams = new URLSearchParams({ tab: 'accounts' })
  if (q.trim()) exportParams.set('q', q.trim())
  if (state) exportParams.set('state', state)
  if (marketingOptIn !== null) exportParams.set('marketing_opt_in', marketingOptIn ? '1' : '0')
  if (view !== 'all') exportParams.set('view', view)

  return (
    <div className={embedded ? '' : 'px-4 py-8 sm:px-6 lg:px-8'}>
      <div className={embedded ? '' : 'mx-auto max-w-7xl'}>
        {!embedded && (
          <div className="mb-6">
            <h1 className="text-2xl font-semibold text-gray-900">Contacts</h1>
            <p className="mt-1 text-sm text-gray-600">
              People you can email — accounts and website signups.
            </p>
          </div>
        )}

        <div className="mb-4 border-b border-gray-200">
          <nav className="flex gap-4" aria-label="Contact types">
            <button
              type="button"
              onClick={() => setTab('accounts')}
              className={`pb-3 text-sm font-medium border-b-2 -mb-px ${
                tab === 'accounts'
                  ? 'border-gray-900 text-gray-900'
                  : 'border-transparent text-gray-500'
              }`}
            >
              Account contacts
            </button>
            <button
              type="button"
              onClick={() => setTab('website')}
              className={`pb-3 text-sm font-medium border-b-2 -mb-px ${
                tab === 'website'
                  ? 'border-gray-900 text-gray-900'
                  : 'border-transparent text-gray-500'
              }`}
            >
              Website signups
            </button>
          </nav>
        </div>

        {tab === 'website' ? (
          <WebsiteSignupsPane />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap gap-3">
              <form
                className="flex flex-1 gap-2 min-w-[200px]"
                onSubmit={(e) => {
                  e.preventDefault()
                  setPage(0)
                  setQ(qDraft)
                }}
              >
                <input
                  type="search"
                  value={qDraft}
                  onChange={(e) => setQDraft(e.target.value)}
                  placeholder="Search email…"
                  className="w-full max-w-xs rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50"
                >
                  Search
                </button>
              </form>
              <select
                value={state}
                onChange={(e) => {
                  setPage(0)
                  setState(e.target.value as PersonLifecycleState | '')
                }}
                className="max-w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="">All states</option>
                {STATES.filter(Boolean).map((s) => (
                  <option key={s} value={s}>
                    {PERSON_STATE_LABELS[s as PersonLifecycleState]}
                  </option>
                ))}
              </select>
              <select
                value={optIn}
                onChange={(e) => {
                  setPage(0)
                  setOptIn(e.target.value as OptInFilter)
                }}
                className="max-w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="">Opt-in: any</option>
                <option value="1">Marketing opt-in</option>
                <option value="unrecorded">Opted in, consent not recorded</option>
                <option value="0">Opted out</option>
              </select>
            </div>

            <div className="mb-4">
              <SegmentActions
                exportUrl={`/api/admin/emails/contacts/export?${exportParams}`}
                campaign={segmentCampaignFor({ view, state, q, marketingOptIn })}
              />
            </div>

            {error && (
              <p className="mb-4 text-sm text-red-600" role="alert">
                {error}
              </p>
            )}

            <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium uppercase text-gray-500">
                        Email
                      </th>
                      <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium uppercase text-gray-500">
                        State
                      </th>
                      <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium uppercase text-gray-500">
                        Opt-in
                      </th>
                      <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium uppercase text-gray-500">
                        Consent
                      </th>
                      <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium uppercase text-gray-500">
                        Confirmed
                      </th>
                      <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium uppercase text-gray-500">
                        Last login
                      </th>
                      <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium uppercase text-gray-500">
                        Places
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {loading && users.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-sm text-gray-500">
                          Loading…
                        </td>
                      </tr>
                    ) : users.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-sm text-gray-500">
                          No contacts match. Try another search.
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => (
                        <tr
                          key={u.id}
                          className="cursor-pointer hover:bg-gray-50"
                          onClick={() => router.push(`/app/admin/people/${u.id}`)}
                        >
                          <td className="min-w-[12rem] px-3 py-3 text-sm font-medium text-gray-900">
                            <Link
                              href={`/app/admin/people/${u.id}`}
                              className="[overflow-wrap:anywhere] hover:underline"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {u.email || 'No email'}
                            </Link>
                          </td>
                          <td className="px-3 py-3 text-sm text-gray-600">
                            {PERSON_STATE_LABELS[u.state]}
                          </td>
                          <td className="px-3 py-3 text-sm">
                            {u.marketing_opt_in ? (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">
                                Yes
                              </span>
                            ) : (
                              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                                No
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-sm">
                            <ConsentIndicator person={u} />
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-sm text-gray-600">
                            {formatDate(u.email_confirmed_at)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-sm text-gray-600">
                            {formatDate(u.last_login_at)}
                          </td>
                          <td className="px-3 py-3 text-sm text-gray-600">{u.places_count}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {total > limit && (
                <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3 text-sm text-gray-600">
                  <span>
                    {page * limit + 1}–{Math.min((page + 1) * limit, total)} of {total}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={page === 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      className="disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={page + 1 >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function WebsiteSignupsPane() {
  return (
    <div>
      <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Website signups stay pending until they confirm by email. To include confirmed subscribers,
        choose Mailing list subscribers or Both in an email&apos;s Recipients.
      </p>
      <MailingListPane />
    </div>
  )
}

function MailingListPane() {
  // Lazy import keeps mailing-list code out of the accounts tab path
  const [Comp, setComp] = useState<ComponentType<{ embedded?: boolean }> | null>(null)
  useEffect(() => {
    void import('@/components/MailingListAdminClient').then((m) => setComp(() => m.default))
  }, [])
  if (!Comp) return <p className="text-sm text-gray-500">Loading…</p>
  return <Comp embedded />
}
