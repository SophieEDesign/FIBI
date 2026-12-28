'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import SegmentActions from '@/components/admin/SegmentActions'
import { CHIP } from '@/components/admin/admin-ui'
import ConsentIndicator from '@/components/admin/ConsentIndicator'
import { PEOPLE_VIEWS, parsePeopleView, type PeopleView } from '@/lib/admin-people-views'
import { segmentCampaignFor } from '@/lib/segment-campaign'
import Link from 'next/link'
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

function stateChipClass(state: PersonLifecycleState) {
  switch (state) {
    case 'activated':
      return 'bg-[#DFF3E8] text-[#1E6B48]'
    case 'awaiting_confirmation':
      return 'bg-[#FDF3D2] text-[#8C6500]'
    case 'confirmed_no_save':
      return 'bg-[#E4F4FE] text-[#14639B]'
    case 'dormant':
      return 'bg-[#F1EEE6] text-[#5C574C]'
    default:
      return 'bg-[#F1EEE6] text-[#5C574C]'
  }
}

export default function AdminPeopleClient() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const view = parsePeopleView(searchParams.get('view'))
  const [users, setUsers] = useState<AdminPersonRow[]>([])
  const [total, setTotal] = useState(0)
  const [viewCounts, setViewCounts] = useState<Partial<Record<PeopleView, number>> | null>(null)
  const [tags, setTags] = useState<string[]>([])
  const [schemaReady, setSchemaReady] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [state, setState] = useState<PersonLifecycleState | ''>('')
  const [tag, setTag] = useState('')
  const [page, setPage] = useState(0)
  const latest = useRef(0)
  const limit = 50

  const filters = new URLSearchParams()
  if (q.trim()) filters.set('q', q.trim())
  if (state) filters.set('state', state)
  if (tag) filters.set('tag', tag)
  if (view !== 'all') filters.set('view', view)
  const filterQuery = filters.toString()

  const chooseView = (next: PeopleView) => {
    setPage(0)
    router.replace(next === 'all' ? pathname : `${pathname}?view=${next}`, { scroll: false })
  }

  const fetchPeople = useCallback(async () => {
    const requestId = ++latest.current
    setLoading(true)
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const params = new URLSearchParams(filterQuery)
      params.set('limit', String(limit))
      params.set('offset', String(page * limit))
      params.set('include_views', '1')
      const res = await fetch(`/api/admin/users?${params}`, { credentials: 'include', headers })
      if (requestId !== latest.current) return
      if (!res.ok) {
        setError(res.status === 403 ? 'Access denied' : "That didn't work. Try again.")
        return
      }
      const data = await res.json()
      if (requestId !== latest.current) return
      setUsers(data.users ?? [])
      setTotal(data.total ?? 0)
      setViewCounts(data.view_counts ?? null)
      setTags(data.tags ?? [])
      setSchemaReady(data.schema_ready !== false)
    } catch {
      if (requestId === latest.current) setError("That didn't work. Try again.")
    } finally {
      if (requestId === latest.current) setLoading(false)
    }
  }, [page, filterQuery])

  useEffect(() => {
    void fetchPeople()
  }, [fetchPeople])

  const totalPages = Math.max(1, Math.ceil(total / limit))
  const tagOptions = tag && !tags.includes(tag) ? [tag, ...tags] : tags

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#17181A]">People</h1>
            <p className="mt-1 text-sm text-[#5C574C]">Search, filter, and open a person&apos;s story.</p>
          </div>
          <SegmentActions
            exportUrl={`/api/admin/users/export?${filterQuery}`}
            campaign={segmentCampaignFor({ view, state, tag, q })}
          />
        </div>

        {!schemaReady && (
          <p className="mb-4 rounded-xl bg-[#FDF3D2] px-3 py-2.5 text-sm text-[#8C6500]">
            Apply the latest database migrations for tags, consent records and quicker views.
          </p>
        )}

        <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Quick views">
          {PEOPLE_VIEWS.map((v) => {
            const active = v.id === view
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={active}
                onClick={() => chooseView(v.id)}
                className={`max-w-full rounded-full border px-3 py-1.5 text-left text-xs transition-colors duration-[130ms] ${
                  active
                    ? 'border-[#2E9EE8] bg-[#E4F4FE] font-medium text-[#14639B]'
                    : 'border-[#E5E5E5] bg-white text-[#5C574C] hover:bg-[#FAF8F3]'
                }`}
              >
                {v.label}
                {viewCounts && <span className="ml-1.5 tabular-nums opacity-75">{viewCounts[v.id] ?? 0}</span>}
              </button>
            )
          })}
        </div>

        <div className="mb-4 flex flex-wrap gap-3">
          <form
            className="flex w-full min-w-0 gap-2 md:w-auto md:flex-1 md:basis-64"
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
              placeholder="Search by email"
              className="min-w-0 flex-1 rounded-full border border-[#E5E5E5] bg-white px-4 py-2 text-sm focus:border-[#2E9EE8] focus:outline-none focus:ring-2 focus:ring-[#2E9EE8]/30"
            />
            <button
              type="submit"
              className="rounded-full bg-[#2E9EE8] px-4 py-2 text-sm font-medium text-white transition-opacity duration-[130ms] hover:opacity-90"
            >
              Search
            </button>
          </form>
          <div className="flex w-full min-w-0 gap-3 sm:w-auto">
            <select
              value={state}
              onChange={(e) => {
                setPage(0)
                setState(e.target.value as PersonLifecycleState | '')
              }}
              className="min-w-0 flex-1 rounded-full border border-[#E5E5E5] bg-white px-4 py-2 text-sm sm:flex-none"
              aria-label="Filter by state"
            >
              <option value="">All states</option>
              {STATES.filter(Boolean).map((s) => (
                <option key={s} value={s}>
                  {PERSON_STATE_LABELS[s as PersonLifecycleState]}
                </option>
              ))}
            </select>
            <select
              value={tag}
              onChange={(e) => {
                setPage(0)
                setTag(e.target.value)
              }}
              className="min-w-0 max-w-full flex-1 rounded-full border border-[#E5E5E5] bg-white px-4 py-2 text-sm sm:max-w-[14rem] sm:flex-none"
              aria-label="Filter by tag"
            >
              <option value="">All tags</option>
              {tagOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && <p className="mb-4 text-sm text-[#9C3226]">{error}</p>}

        <div className="overflow-x-auto rounded-[14px] border border-[#E5E5E5] bg-white shadow-[0_1px_2px_rgba(26,26,24,0.06),0_8px_24px_rgba(46,70,120,0.08)]">
          {loading ? (
            <p className="p-6 text-sm text-[#8A857A]">Loading…</p>
          ) : (
            <table className="min-w-full divide-y divide-[#E5E5E5] text-sm">
              <thead className="bg-[#F5F2EC]">
                <tr>
                  {['Person', 'State', 'Email updates', 'Signed up', 'Places', 'Last seen'].map((h) => (
                    <th key={h} className="whitespace-nowrap px-3 py-3 text-left font-medium text-[#8A857A]">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-[#8A857A]">
                      No people match.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#FAF8F3]">
                      <td className="min-w-[12rem] px-3 py-3">
                        <Link
                          href={`/app/admin/people/${u.id}`}
                          className="font-medium text-[#17181A] [overflow-wrap:anywhere] hover:underline"
                        >
                          {u.email || 'No email'}
                        </Link>
                        {u.tags && u.tags.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {u.tags.slice(0, 3).map((t) => (
                              <span key={t} className={`${CHIP} max-w-[10rem]`}>
                                <span className="truncate">{t}</span>
                              </span>
                            ))}
                            {u.tags.length > 3 && (
                              <span className="text-xs text-[#8A857A]">+{u.tags.length - 3}</span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${stateChipClass(u.state)}`}
                        >
                          {PERSON_STATE_LABELS[u.state]}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <ConsentIndicator person={u} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-[#5C574C]">{formatDate(u.created_at)}</td>
                      <td className="px-3 py-3 text-[#5C574C]">{u.places_count}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-[#5C574C]">
                        {formatDate(u.last_login_at || u.last_activity_at || null)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-[#5C574C]">
          <span>
            {total} {total === 1 ? 'person' : 'people'} · page {page + 1} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="rounded-full border border-[#E5E5E5] bg-white px-3 py-1.5 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-full border border-[#E5E5E5] bg-white px-3 py-1.5 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
