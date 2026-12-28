'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import {
  ADMIN_CARD,
  AdminFetchError,
  adminFetch,
  BTN_PRIMARY,
  BTN_SECONDARY,
  CHIP,
  errorText,
  Field,
  formatDay,
  INPUT,
  TEXTAREA,
} from '@/components/admin/admin-ui'
import OutreachForm, { type OutreachEntry } from '@/components/admin/OutreachForm'
import PersonNotes from '@/components/admin/PersonNotes'
import PersonTags from '@/components/admin/PersonTags'
import {
  CREATOR_KINDS,
  CREATOR_PLATFORMS,
  CREATOR_STATUSES,
  isFollowUpDue,
  OUTREACH_CHANNELS,
  ukToday,
  type CreatorKind,
  type CreatorPlatform,
  type CreatorStatus,
} from '@/lib/admin-people-views'

type Creator = {
  id: string
  user_id: string | null
  email: string | null
  name: string
  handle: string | null
  platform: CreatorPlatform
  kind: CreatorKind
  status: CreatorStatus
  next_follow_up_on: string | null
  feedback_notes: string | null
  board_itinerary_id: string | null
  board_name?: string | null
  claim_request_id: string | null
  claim_status?: string | null
  last_outreach_at?: string | null
}

type Suggestion = {
  id: string
  itinerary_id: string
  claimant_name: string
  claimant_email: string
  claimant_handle: string | null
  status: string
  board_name: string | null
}

type Board = { id: string; name: string }

type Draft = {
  name: string
  handle: string
  platform: CreatorPlatform
  kind: CreatorKind
  status: CreatorStatus
  email: string
  next_follow_up_on: string
  board_itinerary_id: string
  feedback_notes: string
  claim_request_id: string
}

const EMPTY: Draft = {
  name: '',
  handle: '',
  platform: 'instagram',
  kind: 'creator',
  status: 'prospect',
  email: '',
  next_follow_up_on: '',
  board_itinerary_id: '',
  feedback_notes: '',
  claim_request_id: '',
}

const STATUSES = Object.keys(CREATOR_STATUSES) as CreatorStatus[]

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function Options({ options }: { options: Record<string, string> }) {
  return (
    <>
      {Object.entries(options).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </>
  )
}

function draftFrom(c: Creator): Draft {
  return {
    name: c.name,
    handle: c.handle ?? '',
    platform: c.platform,
    kind: c.kind,
    status: c.status,
    email: c.email ?? '',
    next_follow_up_on: c.next_follow_up_on ?? '',
    board_itinerary_id: c.board_itinerary_id ?? '',
    feedback_notes: c.feedback_notes ?? '',
    claim_request_id: c.claim_request_id ?? '',
  }
}

function CreatorForm({
  initial,
  boards,
  saveLabel,
  onSave,
  onCancel,
}: {
  initial: Draft
  boards: Board[]
  saveLabel: string
  onSave: (draft: Draft) => Promise<void>
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        try {
          await onSave(draft)
        } catch (err) {
          setError(errorText(err))
          setBusy(false)
        }
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Name">
          <input value={draft.name} onChange={(e) => set('name', e.target.value)} maxLength={120} required className={INPUT} />
        </Field>
        <Field label="Handle">
          <input value={draft.handle} onChange={(e) => set('handle', e.target.value)} maxLength={100} placeholder="handle" className={INPUT} />
        </Field>
        <Field label="Platform">
          <select value={draft.platform} onChange={(e) => set('platform', e.target.value as CreatorPlatform)} className={INPUT}>
            <Options options={CREATOR_PLATFORMS} />
          </select>
        </Field>
        <Field label="Kind">
          <select value={draft.kind} onChange={(e) => set('kind', e.target.value as CreatorKind)} className={INPUT}>
            <Options options={CREATOR_KINDS} />
          </select>
        </Field>
        <Field label="Status">
          <select value={draft.status} onChange={(e) => set('status', e.target.value as CreatorStatus)} className={INPUT}>
            <Options options={CREATOR_STATUSES} />
          </select>
        </Field>
        <Field label="Next follow-up">
          <input type="date" value={draft.next_follow_up_on} onChange={(e) => set('next_follow_up_on', e.target.value)} className={INPUT} />
        </Field>
        <Field label="Email (links an account if there is one)">
          <input type="email" value={draft.email} onChange={(e) => set('email', e.target.value)} className={INPUT} />
        </Field>
        <Field label="Linked board">
          <select value={draft.board_itinerary_id} onChange={(e) => set('board_itinerary_id', e.target.value)} className={INPUT}>
            <option value="">No board</option>
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Feedback notes">
        <textarea value={draft.feedback_notes} onChange={(e) => set('feedback_notes', e.target.value)} maxLength={4000} rows={3} className={TEXTAREA} />
      </Field>
      {error && (
        <p className="text-xs text-[#9C3226]" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy || !draft.name.trim()} className={BTN_PRIMARY}>
          {busy ? 'Saving…' : saveLabel}
        </button>
        <button type="button" onClick={onCancel} className={BTN_SECONDARY}>
          Cancel
        </button>
      </div>
    </form>
  )
}

/** Saves the date once typing or picking is done, so half-typed dates aren't stored. */
function FollowUpInput({ value, label, onSave }: { value: string | null; label: string; onSave: (next: string | null) => Promise<void> }) {
  const [draft, setDraft] = useState(value ?? '')
  useEffect(() => setDraft(value ?? ''), [value])

  const commit = async () => {
    if (draft === (value ?? '')) return
    if (draft && draft < '2000-01-01') return setDraft(value ?? '')
    await onSave(draft || null)
  }

  return (
    <input
      type="date"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
      aria-label={label}
      className={INPUT}
    />
  )
}

function CreatorEntry({ creator: c, boards, today, onChanged }: { creator: Creator; boards: Board[]; today: string; onChanged: () => Promise<void> }) {
  const [mode, setMode] = useState<'view' | 'edit' | 'outreach' | 'history'>('view')
  const [history, setHistory] = useState<OutreachEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const due = isFollowUpDue(c, today)
  const url = `/api/admin/creators/${c.id}`

  const patch = async (body: Record<string, unknown>) => {
    setError(null)
    try {
      await adminFetch(url, 'PATCH', body)
      await onChanged()
    } catch (err) {
      setError(errorText(err))
    }
  }

  const toggleHistory = async () => {
    if (mode === 'history') return setMode('view')
    setMode('history')
    setHistory(null)
    try {
      const data = await adminFetch<{ outreach: OutreachEntry[] }>(url)
      setHistory(data.outreach ?? [])
    } catch (err) {
      setError(errorText(err))
      setMode('view')
    }
  }

  const remove = async () => {
    if (!window.confirm(`Remove ${c.name} from the tracker?`)) return
    try {
      await adminFetch(url, 'DELETE')
      await onChanged()
    } catch (err) {
      setError(errorText(err))
    }
  }

  const tagsUrl = c.user_id
    ? `/api/admin/people/${c.user_id}/tags`
    : c.email
      ? `/api/admin/people/by-email/tags?email=${encodeURIComponent(c.email)}`
      : null
  const notesUrl = c.user_id
    ? `/api/admin/people/${c.user_id}/notes`
    : c.email
      ? `/api/admin/people/by-email/notes?email=${encodeURIComponent(c.email)}`
      : null

  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))] lg:items-start">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="break-words font-medium text-[#17181A]">{c.name}</span>
            <span className={CHIP}>{CREATOR_KINDS[c.kind] ?? c.kind}</span>
            {due && (
              <span className="rounded-full bg-[#FDF3D2] px-2.5 py-0.5 text-xs font-medium text-[#8C6500]">Follow-up due</span>
            )}
          </p>
          <p className="mt-0.5 break-words text-xs text-[#5C574C]">
            {c.handle ? `@${c.handle.replace(/^@+/, '')} · ` : ''}
            {CREATOR_PLATFORMS[c.platform] ?? c.platform}
          </p>
          {c.user_id ? (
            <Link href={`/app/admin/people/${c.user_id}`} className="mt-0.5 block truncate text-xs text-[#14639B] hover:underline">
              {c.email ?? 'Open account'}
            </Link>
          ) : (
            c.email && <p className="mt-0.5 truncate text-xs text-[#8A857A]">{c.email}</p>
          )}
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:contents">
          <Field label="Status">
            <select
              value={c.status}
              onChange={(e) => patch({ status: e.target.value })}
              aria-label={`Status for ${c.name}`}
              className={INPUT}
            >
              <Options options={CREATOR_STATUSES} />
            </select>
          </Field>
          <Field label="Next follow-up">
            <FollowUpInput
              value={c.next_follow_up_on}
              onSave={(next) => patch({ next_follow_up_on: next })}
              label={`Next follow-up for ${c.name}`}
            />
          </Field>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:col-span-2 lg:contents">
            <div className="min-w-0">
              <dt className="mb-1 text-xs font-medium text-[#5C574C]">Last outreach</dt>
              <dd className="text-[#17181A]">{formatDay(c.last_outreach_at)}</dd>
              <dt className="mb-1 mt-2 text-xs font-medium text-[#5C574C]">Claim</dt>
              <dd className="text-[#17181A]">
                {c.claim_status ? (
                  <Link href="/app/admin/moderation?tab=claims" className="text-[#14639B] hover:underline">
                    {capitalise(c.claim_status)}
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="mb-1 text-xs font-medium text-[#5C574C]">Linked board</dt>
              <dd className="break-words text-[#17181A]">{c.board_name ?? '—'}</dd>
            </div>
          </dl>
        </div>
      </div>

      {c.feedback_notes && mode !== 'edit' && (
        <p className="mt-3 whitespace-pre-wrap break-words text-sm text-[#5C574C]">{c.feedback_notes}</p>
      )}

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <button type="button" onClick={() => setMode('outreach')} className="text-[#14639B] hover:underline">
          Log outreach
        </button>
        <button type="button" onClick={() => setMode('edit')} className="text-[#14639B] hover:underline">
          Edit
        </button>
        <button type="button" onClick={toggleHistory} aria-expanded={mode === 'history'} className="text-[#14639B] hover:underline">
          {mode === 'history' ? 'Hide details' : 'History and notes'}
        </button>
        <button type="button" onClick={remove} className="text-[#9C3226] hover:underline">
          Remove
        </button>
      </div>

      {error && (
        <p className="mt-2 text-xs text-[#9C3226]" role="alert">
          {error}
        </p>
      )}

      {mode === 'edit' && (
        <div className="mt-3 rounded-[14px] bg-[#FAF8F3] p-3 sm:p-4">
          <CreatorForm
            initial={draftFrom(c)}
            boards={boards}
            saveLabel="Save"
            onCancel={() => setMode('view')}
            onSave={async (draft) => {
              await adminFetch(url, 'PATCH', draft)
              setMode('view')
              await onChanged()
            }}
          />
        </div>
      )}
      {mode === 'outreach' && (
        <OutreachForm
          endpoint={`${url}/outreach`}
          defaultChannel={c.platform === 'tiktok' ? 'dm_tiktok' : c.platform === 'instagram' ? 'dm_instagram' : 'email'}
          onCancel={() => setMode('view')}
          onSaved={() => {
            setMode('view')
            void onChanged()
          }}
        />
      )}
      {mode === 'history' && (
        <div className="mt-3 space-y-5 rounded-[14px] bg-[#FAF8F3] p-3 sm:p-4">
          <div>
            <h3 className="text-sm font-semibold text-[#17181A]">Outreach</h3>
            {history === null ? (
              <p className="mt-1 text-sm text-[#8A857A]">Loading…</p>
            ) : history.length === 0 ? (
              <p className="mt-1 text-sm text-[#8A857A]">No outreach yet.</p>
            ) : (
              <ul className="mt-1 divide-y divide-[#E5E5E5]">
                {history.map((o) => (
                  <li key={o.id} className="py-2 text-sm">
                    <p className="text-xs text-[#8A857A]">
                      {formatDay(o.happened_at)} · {OUTREACH_CHANNELS[o.channel] ?? o.channel}
                    </p>
                    <p className="whitespace-pre-wrap break-words text-[#17181A]">{o.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {tagsUrl && <PersonTags endpoint={tagsUrl} bare />}
          {notesUrl && <PersonNotes endpoint={notesUrl} bare />}
        </div>
      )}
    </li>
  )
}

export default function AdminCreatorsClient() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const dueOnly = searchParams.get('due') === '1'
  const [creators, setCreators] = useState<Creator[]>([])
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [boards, setBoards] = useState<Board[]>([])
  const [loading, setLoading] = useState(true)
  const [schemaMissing, setSchemaMissing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState<{ key: string; draft: Draft } | null>(null)
  const [kind, setKind] = useState<CreatorKind | ''>('')
  const today = ukToday()

  const load = useCallback(async () => {
    try {
      const data = await adminFetch<{ creators: Creator[]; suggestions: Suggestion[]; boards: Board[] }>('/api/admin/creators')
      setCreators(data.creators ?? [])
      setSuggestions(data.suggestions ?? [])
      setBoards(data.boards ?? [])
      setError(null)
    } catch (err) {
      setSchemaMissing(err instanceof AdminFetchError && err.schemaMissing)
      setError(errorText(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const dueCount = creators.filter((c) => isFollowUpDue(c, today)).length
  const shown = creators.filter((c) => (!dueOnly || isFollowUpDue(c, today)) && (!kind || c.kind === kind))
  const filterClass = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs ${
      active ? 'border-[#2E9EE8] bg-[#E4F4FE] font-medium text-[#14639B]' : 'border-[#E5E5E5] bg-white text-[#5C574C] hover:bg-[#FAF8F3]'
    }`

  const startAdding = (key: string, draft: Draft) => {
    setAdding({ key, draft })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#17181A]">Creators &amp; beta</h1>
            <p className="mt-1 text-sm text-[#5C574C]">Keep track of who you&apos;re talking to and when to follow up.</p>
          </div>
          {!schemaMissing && (
            <button type="button" onClick={() => startAdding('new', EMPTY)} className={BTN_PRIMARY}>
              Add entry
            </button>
          )}
        </div>

        {error && (
          <p className="text-sm text-[#9C3226]" role="alert">
            {error}
          </p>
        )}

        {adding && (
          <section className={ADMIN_CARD}>
            <h2 className="mb-3 text-base font-semibold text-[#17181A]">New entry</h2>
            <CreatorForm
              key={adding.key}
              initial={adding.draft}
              boards={boards}
              saveLabel="Add to tracker"
              onCancel={() => setAdding(null)}
              onSave={async (draft) => {
                await adminFetch('/api/admin/creators', 'POST', draft)
                setAdding(null)
                await load()
              }}
            />
          </section>
        )}

        {loading ? (
          <p className="text-sm text-[#8A857A]">Loading…</p>
        ) : schemaMissing ? null : (
          <>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter tracker">
              <button type="button" aria-pressed={!dueOnly} onClick={() => router.replace(pathname)} className={filterClass(!dueOnly)}>
                All {creators.length}
              </button>
              <button
                type="button"
                aria-pressed={dueOnly}
                onClick={() => router.replace(`${pathname}?due=1`)}
                className={filterClass(dueOnly)}
              >
                Follow-ups due {dueCount}
              </button>
              <span className="w-2" />
              {(Object.keys(CREATOR_KINDS) as CreatorKind[]).map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(kind === k ? '' : k)} className={filterClass(kind === k)}>
                  {CREATOR_KINDS[k]}
                </button>
              ))}
            </div>

            {!dueOnly && suggestions.length > 0 && (
              <section className={ADMIN_CARD}>
                <h2 className="text-base font-semibold text-[#17181A]">From board claims</h2>
                <p className="mt-0.5 text-xs text-[#8A857A]">People who claimed a board and aren&apos;t in the tracker yet.</p>
                <ul className="mt-2 divide-y divide-[#E5E5E5]">
                  {suggestions.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <span className="min-w-0 break-words text-[#17181A]">
                        {s.claimant_name}
                        {s.claimant_handle && <span className="text-[#5C574C]"> · {s.claimant_handle}</span>}
                        <span className="block text-xs text-[#8A857A]">
                          {capitalise(s.status)} claim{s.board_name ? ` · ${s.board_name}` : ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        className={BTN_SECONDARY}
                        onClick={() =>
                          startAdding(s.id, {
                            ...EMPTY,
                            name: s.claimant_name,
                            handle: s.claimant_handle ?? '',
                            email: s.claimant_email,
                            status: s.status === 'approved' ? 'board_live' : 'prospect',
                            board_itinerary_id: s.itinerary_id,
                            claim_request_id: s.id,
                          })
                        }
                      >
                        Add
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {shown.length === 0 ? (
              <section className={ADMIN_CARD}>
                <p className="text-sm text-[#8A857A]">
                  {dueOnly ? 'No follow-ups due.' : 'Nobody here yet. Add your first creator or beta tester.'}
                </p>
              </section>
            ) : (
              STATUSES.map((status) => {
                const group = shown.filter((c) => c.status === status)
                if (!group.length) return null
                return (
                  <section key={status} aria-label={CREATOR_STATUSES[status]}>
                    <h2 className="mb-2 text-sm font-semibold text-[#5C574C]">
                      {CREATOR_STATUSES[status]} <span className="font-normal text-[#8A857A]">{group.length}</span>
                    </h2>
                    <ul className={`${ADMIN_CARD} divide-y divide-[#E5E5E5]`}>
                      {group.map((c) => (
                        <CreatorEntry key={c.id} creator={c} boards={boards} today={today} onChanged={load} />
                      ))}
                    </ul>
                  </section>
                )
              })
            )}
          </>
        )}
      </div>
    </div>
  )
}
