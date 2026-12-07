'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'
import { formatGbp } from '@/lib/costing/currency'
import type {
  ExperienceMatchCandidate,
  ExperienceReport,
  ExperienceSubmission,
} from '@/types/database'


type TabKey = 'submissions' | 'duplicates' | 'boards' | 'reports'

interface QueueSubmitter {
  userId: string
  name: string | null
  email: string | null
  totalSubmissions: number
}

type QueueSubmission = ExperienceSubmission & { submitter: QueueSubmitter | null }

interface EnrichedDuplicate extends ExperienceMatchCandidate {
  source_experience: { id: string; slug: string; name: string; where_label: string | null } | null
  submission: { id: string; name: string; city: string | null } | null
  candidate_experience: { id: string; slug: string; name: string; where_label: string | null } | null
}

interface ModerationBoard {
  id: string
  name: string
  public_slug: string | null
  public_description: string | null
  published_at: string | null
  directory_status: 'pending_review' | 'approved' | 'rejected' | 'unlisted'
  directory_submitted_at: string | null
  directory_featured: boolean
  directory_moderation_note: string | null
}

interface EnrichedReport extends ExperienceReport {
  target_experience: { id: string; slug: string; name: string } | null
}

export default function AdminModerationPage() {
  const [tab, setTab] = useState<TabKey>('submissions')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [counts, setCounts] = useState({
    submissions: 0,
    duplicates: 0,
    pendingBoards: 0,
    reports: 0,
  })
  const [submissions, setSubmissions] = useState<QueueSubmission[]>([])
  const [duplicates, setDuplicates] = useState<EnrichedDuplicate[]>([])
  const [boards, setBoards] = useState<ModerationBoard[]>([])
  const [reports, setReports] = useState<EnrichedReport[]>([])
  const [notesByItem, setNotesByItem] = useState<Record<string, string>>({})

  const loadQueues = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/moderation', {
        credentials: 'include',
        headers,
      })
      if (!res.ok) throw new Error('Failed to load moderation queues')
      const data = await res.json()
      setCounts(data.counts ?? { submissions: 0, duplicates: 0, pendingBoards: 0, reports: 0 })
      setSubmissions(data.submissions ?? [])
      setDuplicates(data.duplicates ?? [])
      setBoards(data.boards ?? [])
      setReports(data.reports ?? [])
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadQueues()
  }, [loadQueues])

  const actOnSubmission = async (id: string, body: Record<string, unknown>) => {
    setBusyId(id)
    setError(null)
    try {
      const headers = {
        ...(await getAdminAuthHeaders()),
        'Content-Type': 'application/json',
      }
      const res = await fetch(`/api/admin/moderation/submissions/${id}`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          ...body,
          moderator_notes: notesByItem[id] || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Action failed')
      await loadQueues()
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setBusyId(null)
    }
  }

  const actOnDuplicate = async (id: string, resolution: string) => {
    setBusyId(id)
    setError(null)
    try {
      const headers = {
        ...(await getAdminAuthHeaders()),
        'Content-Type': 'application/json',
      }
      const res = await fetch(`/api/admin/moderation/duplicates/${id}`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          resolution,
          resolution_notes: notesByItem[id] || null,
        }),
      })
      if (!res.ok) throw new Error('Action failed')
      await loadQueues()
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setBusyId(null)
    }
  }

  const actOnBoard = async (id: string, directoryStatus: string, featured?: boolean) => {
    setBusyId(id)
    setError(null)
    try {
      const headers = {
        ...(await getAdminAuthHeaders()),
        'Content-Type': 'application/json',
      }
      const res = await fetch(`/api/admin/moderation/boards/${id}`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          directory_status: directoryStatus,
          directory_featured: featured ?? false,
          directory_moderation_note: notesByItem[id] || null,
        }),
      })
      if (!res.ok) throw new Error('Action failed')
      await loadQueues()
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setBusyId(null)
    }
  }

  const actOnReport = async (id: string, status: 'resolved' | 'dismissed') => {
    setBusyId(id)
    setError(null)
    try {
      const headers = {
        ...(await getAdminAuthHeaders()),
        'Content-Type': 'application/json',
      }
      const res = await fetch(`/api/admin/moderation/reports/${id}`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          status,
          moderator_notes: notesByItem[id] || null,
        }),
      })
      if (!res.ok) throw new Error('Action failed')
      await loadQueues()
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setBusyId(null)
    }
  }

  const tabs: Array<{ key: TabKey; label: string; badge: number }> = [
    { key: 'submissions', label: 'Submissions', badge: counts.submissions },
    { key: 'duplicates', label: 'Duplicates & venues', badge: counts.duplicates },
    { key: 'boards', label: 'Creator collections', badge: counts.pendingBoards },
    { key: 'reports', label: 'Reports & corrections', badge: counts.reports },
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17181A]">
            Directory moderation
          </h1>
          <p className="mt-1 text-sm text-[#5C574C]">
            Review community suggestions, uncertain duplicate candidates, public creator collections, and correction notes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadQueues()}
          className="rounded-full border border-[#E5E5E5] bg-white px-4 py-2 text-xs font-medium text-[#17181A] hover:bg-[#F5F2EC]"
        >
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#E5E5E5] pb-3">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.key
                ? 'bg-[#E4F4FE] text-[#14639B]'
                : 'text-[#5C574C] hover:bg-[#F5F2EC] hover:text-[#17181A]'
            }`}
          >
            <span>{t.label}</span>
            <span className="rounded-full bg-white/80 px-2 py-0.5 text-xs">{t.badge}</span>
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-[#5C574C]">Loading queues…</p>
      ) : null}

      {!loading && tab === 'submissions' ? (
        <div className="space-y-4">
          {submissions.length === 0 ? (
            <p className="rounded-2xl border border-[#E5E5E5] bg-white p-8 text-center text-sm text-[#5C574C]">
              No pending community submissions.
            </p>
          ) : (
            submissions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-2xl border border-[#E5E5E5] bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#8A857A]">
                      <span className="uppercase tracking-wide font-semibold">{sub.category}</span>
                      <span>· {sub.experience_type}</span>
                      <span>· {sub.schedule_type}</span>
                      {sub.start_date ? <span>· {sub.start_date}</span> : null}
                    </div>
                    <h2 className="mt-1 text-lg font-semibold text-[#17181A]">{sub.name}</h2>
                    <p className="text-sm text-[#5C574C]">
                      {[sub.city, sub.country].filter(Boolean).join(', ') || 'Location not set'}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#F5F2EC] px-3 py-1 text-xs font-medium text-[#5C574C]">
                    {sub.status}
                  </span>
                </div>

                <div className="rounded-xl border border-[#E5E5E5] bg-[#FAF9F6] px-4 py-3 text-xs text-[#5C574C] space-y-1">
                  {sub.submitter ? (
                    <>
                      <p>
                        <span className="font-medium text-[#17181A]">Suggested by: </span>
                        {sub.submitter.name || 'No name on profile'}
                        {sub.submitter.email ? ` · ${sub.submitter.email}` : ''}
                      </p>
                      <p>
                        <span className="font-medium text-[#17181A]">Suggestions sent: </span>
                        {sub.submitter.totalSubmissions}
                        {sub.submitter.totalSubmissions > 1 ? ' (repeat contributor)' : ' (first suggestion)'}
                      </p>
                    </>
                  ) : (
                    <p>
                      <span className="font-medium text-[#17181A]">Suggested by: </span>
                      Former contributor (account deleted)
                    </p>
                  )}
                  <p>
                    <span className="font-medium text-[#17181A]">Public credit: </span>
                    {sub.show_credit && sub.credit_display_name
                      ? `Opted in as "${sub.credit_display_name}"`
                      : 'Not credited (default)'}
                  </p>
                </div>

                {sub.summary ? <p className="text-sm text-[#17181A]">{sub.summary}</p> : null}

                <div className="grid gap-3 sm:grid-cols-3 text-xs text-[#5C574C]">
                  <div>
                    <span className="font-medium text-[#17181A]">Official site: </span>
                    {sub.official_url ? (
                      <a
                        href={sub.official_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#14639B] underline break-all"
                      >
                        {sub.official_url}
                      </a>
                    ) : (
                      'None'
                    )}
                  </div>
                  <div>
                    <span className="font-medium text-[#17181A]">Prices: </span>
                    Adult {sub.adult_ticket_pence != null ? formatGbp(sub.adult_ticket_pence) : '—'} ·
                    Child {sub.child_ticket_pence != null ? formatGbp(sub.child_ticket_pence) : '—'} ·
                    Parking {sub.parking_pence != null ? formatGbp(sub.parking_pence) : '—'}
                  </div>
                  <div>
                    <span className="font-medium text-[#17181A]">Price note: </span>
                    {sub.price_note || '—'}
                  </div>
                </div>

                <div>
                  <input
                    type="text"
                    value={notesByItem[sub.id] || ''}
                    onChange={(e) =>
                      setNotesByItem((prev) => ({ ...prev, [sub.id]: e.target.value }))
                    }
                    placeholder="Optional moderator note"
                    className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-xs text-[#17181A]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === sub.id}
                    onClick={() =>
                      void actOnSubmission(sub.id, {
                        action: 'approve_new_experience',
                        publish: true,
                      })
                    }
                    className="rounded-full bg-[#14639B] px-4 py-2 text-xs font-medium text-white hover:opacity-95 disabled:opacity-50"
                  >
                    Approve & publish
                  </button>
                  <button
                    type="button"
                    disabled={busyId === sub.id}
                    onClick={() =>
                      void actOnSubmission(sub.id, {
                        action: 'approve_new_experience',
                        publish: false,
                      })
                    }
                    className="rounded-full border border-[#E5E5E5] bg-white px-4 py-2 text-xs font-medium text-[#17181A] hover:bg-[#F5F2EC] disabled:opacity-50"
                  >
                    Approve as draft
                  </button>
                  {sub.venue_experience_id ? (
                    <button
                      type="button"
                      disabled={busyId === sub.id}
                      onClick={() =>
                        void actOnSubmission(sub.id, {
                          action: 'approve_event_at_venue',
                          venue_experience_id: sub.venue_experience_id,
                          publish: true,
                        })
                      }
                      className="rounded-full border border-[#14639B] bg-[#E4F4FE] px-4 py-2 text-xs font-medium text-[#14639B] disabled:opacity-50"
                    >
                      Approve as separate event at venue
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={busyId === sub.id}
                    onClick={() => void actOnSubmission(sub.id, { action: 'needs_changes' })}
                    className="rounded-full border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-medium text-[#5C574C] hover:bg-[#F5F2EC] disabled:opacity-50"
                  >
                    Needs changes
                  </button>
                  <button
                    type="button"
                    disabled={busyId === sub.id}
                    onClick={() => void actOnSubmission(sub.id, { action: 'reject' })}
                    className="rounded-full border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}

      {!loading && tab === 'duplicates' ? (
        <div className="space-y-4">
          {duplicates.length === 0 ? (
            <p className="rounded-2xl border border-[#E5E5E5] bg-white p-8 text-center text-sm text-[#5C574C]">
              No uncertain duplicate candidates waiting for review.
            </p>
          ) : (
            duplicates.map((dup) => (
              <div
                key={dup.id}
                className="rounded-2xl border border-[#E5E5E5] bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A857A]">
                  <span>
                    Suggested: <strong className="text-[#17181A]">{dup.suggested_relation}</strong> ·
                    Confidence {(Number(dup.confidence_score) * 100).toFixed(0)}%
                  </span>
                  <span>
                    Signals: {Array.isArray(dup.match_reasons) ? dup.match_reasons.join(', ') : ''}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#E5E5E5] bg-[#FAF9F6] p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#8A857A]">
                      Incoming ({dup.source_type})
                    </p>
                    {dup.source_experience ? (
                      <p className="mt-1 text-sm font-semibold text-[#17181A]">
                        <Link
                          href={`/app/admin/experiences/${dup.source_experience.id}`}
                          className="text-[#14639B] hover:underline"
                        >
                          {dup.source_experience.name}
                        </Link>
                      </p>
                    ) : dup.submission ? (
                      <p className="mt-1 text-sm font-semibold text-[#17181A]">
                        Submission: {dup.submission.name}{' '}
                        {dup.submission.city ? `(${dup.submission.city})` : ''}
                      </p>
                    ) : (
                      <p className="mt-1 text-sm text-[#5C574C]">Source item</p>
                    )}
                  </div>

                  <div className="rounded-xl border border-[#E5E5E5] bg-[#FAF9F6] p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#8A857A]">
                      Existing published experience
                    </p>
                    {dup.candidate_experience ? (
                      <p className="mt-1 text-sm font-semibold text-[#17181A]">
                        <Link
                          href={`/app/admin/experiences/${dup.candidate_experience.id}`}
                          className="text-[#14639B] hover:underline"
                        >
                          {dup.candidate_experience.name}
                        </Link>
                        {dup.candidate_experience.where_label
                          ? ` · ${dup.candidate_experience.where_label}`
                          : ''}
                      </p>
                    ) : (
                      <p className="mt-1 text-sm text-[#5C574C]">{dup.candidate_experience_id}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === dup.id}
                    onClick={() => void actOnDuplicate(dup.id, 'confirmed_same')}
                    className="rounded-full bg-[#14639B] px-4 py-2 text-xs font-medium text-white hover:opacity-95 disabled:opacity-50"
                  >
                    Confirm duplicate
                  </button>
                  <button
                    type="button"
                    disabled={busyId === dup.id}
                    onClick={() => void actOnDuplicate(dup.id, 'linked_event_at_venue')}
                    className="rounded-full border border-[#14639B] bg-[#E4F4FE] px-4 py-2 text-xs font-medium text-[#14639B] disabled:opacity-50"
                  >
                    Link as separate event at venue
                  </button>
                  <button
                    type="button"
                    disabled={busyId === dup.id}
                    onClick={() => void actOnDuplicate(dup.id, 'distinct_keep_both')}
                    className="rounded-full border border-[#E5E5E5] bg-white px-4 py-2 text-xs font-medium text-[#17181A] hover:bg-[#F5F2EC] disabled:opacity-50"
                  >
                    Keep both separate
                  </button>
                  <button
                    type="button"
                    disabled={busyId === dup.id}
                    onClick={() => void actOnDuplicate(dup.id, 'dismissed')}
                    className="rounded-full px-3 py-2 text-xs text-[#8A857A] hover:text-[#17181A]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}

      {!loading && tab === 'boards' ? (
        <div className="space-y-4">
          {boards.length === 0 ? (
            <p className="rounded-2xl border border-[#E5E5E5] bg-white p-8 text-center text-sm text-[#5C574C]">
              No creator collections pending review or listed yet.
            </p>
          ) : (
            boards.map((board) => (
              <div
                key={board.id}
                className="rounded-2xl border border-[#E5E5E5] bg-white p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-[#17181A]">{board.name}</h2>
                    {board.public_slug ? (
                      <a
                        href={`/board/${board.public_slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-[#14639B] hover:underline"
                      >
                        /board/{board.public_slug}
                      </a>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    {board.directory_featured ? (
                      <span className="rounded-full bg-[#E4F4FE] px-2.5 py-0.5 text-xs font-medium text-[#14639B]">
                        Featured
                      </span>
                    ) : null}
                    <span className="rounded-full bg-[#F5F2EC] px-3 py-1 text-xs font-medium text-[#5C574C]">
                      {board.directory_status}
                    </span>
                  </div>
                </div>

                {board.public_description ? (
                  <p className="text-sm text-[#5C574C]">{board.public_description}</p>
                ) : null}

                <input
                  type="text"
                  value={notesByItem[board.id] || ''}
                  onChange={(e) =>
                    setNotesByItem((prev) => ({ ...prev, [board.id]: e.target.value }))
                  }
                  placeholder="Optional editor note (visible to board owner if rejected)"
                  className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-xs text-[#17181A]"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === board.id}
                    onClick={() => void actOnBoard(board.id, 'approved', false)}
                    className="rounded-full bg-[#14639B] px-4 py-2 text-xs font-medium text-white hover:opacity-95 disabled:opacity-50"
                  >
                    Approve for Collections
                  </button>
                  <button
                    type="button"
                    disabled={busyId === board.id}
                    onClick={() => void actOnBoard(board.id, 'approved', true)}
                    className="rounded-full border border-[#14639B] bg-[#E4F4FE] px-4 py-2 text-xs font-medium text-[#14639B] disabled:opacity-50"
                  >
                    Approve & feature
                  </button>
                  <button
                    type="button"
                    disabled={busyId === board.id}
                    onClick={() => void actOnBoard(board.id, 'rejected', false)}
                    className="rounded-full border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    Reject from directory
                  </button>
                  {board.directory_status === 'approved' ? (
                    <button
                      type="button"
                      disabled={busyId === board.id}
                      onClick={() => void actOnBoard(board.id, 'unlisted', false)}
                      className="rounded-full border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-medium text-[#5C574C] hover:bg-[#F5F2EC] disabled:opacity-50"
                    >
                      Return to unlisted
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}

      {!loading && tab === 'reports' ? (
        <div className="space-y-4">
          {reports.length === 0 ? (
            <p className="rounded-2xl border border-[#E5E5E5] bg-white p-8 text-center text-sm text-[#5C574C]">
              No open reports or correction notes.
            </p>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-2xl border border-[#E5E5E5] bg-white p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A857A]">
                  <span>
                    Target: <strong className="text-[#17181A]">{rep.target_type}</strong> · Reason:{' '}
                    <strong className="text-[#17181A]">{rep.reason.replace(/_/g, ' ')}</strong>
                  </span>
                  <span>{new Date(rep.created_at).toLocaleDateString('en-GB')}</span>
                </div>

                {rep.target_experience ? (
                  <p className="text-sm font-medium text-[#17181A]">
                    <Link
                      href={`/app/admin/experiences/${rep.target_experience.id}`}
                      className="text-[#14639B] hover:underline"
                    >
                      Edit {rep.target_experience.name}
                    </Link>
                  </p>
                ) : null}

                {rep.details ? <p className="text-sm text-[#17181A]">{rep.details}</p> : null}

                {rep.suggested_source_url ? (
                  <p className="text-xs">
                    Source:{' '}
                    <a
                      href={rep.suggested_source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#14639B] underline break-all"
                    >
                      {rep.suggested_source_url}
                    </a>
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void actOnReport(rep.id, 'resolved')}
                    className="rounded-full bg-[#14639B] px-4 py-2 text-xs font-medium text-white hover:opacity-95 disabled:opacity-50"
                  >
                    Mark resolved
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void actOnReport(rep.id, 'dismissed')}
                    className="rounded-full border border-[#E5E5E5] bg-white px-4 py-2 text-xs font-medium text-[#5C574C] hover:bg-[#F5F2EC] disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}
