'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ADMIN_CARD, AdminFetchError, adminFetch, BTN_SECONDARY, errorText } from '@/components/admin/admin-ui'
import OutreachForm, { type OutreachEntry } from '@/components/admin/OutreachForm'
import { OUTREACH_CHANNELS, OUTREACH_DIRECTIONS } from '@/lib/admin-people-views'

export type EmailEvent = {
  id: string
  templateSlug: string
  campaignId: string | null
  sentAt: string
  status: string
  openedAt: string | null
  bouncedAt: string | null
  unsubscribedAt: string | null
}

function formatWhen(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function outcomeFor(ev: EmailEvent) {
  if (ev.status === 'failed') return 'Failed'
  if (ev.bouncedAt) return 'Bounced'
  if (ev.unsubscribedAt) return 'Unsubscribed'
  if (ev.openedAt) return 'Opened'
  return 'Sent'
}

const MANUAL = 'rounded-full bg-[#E4F4FE] px-2 py-0.5 text-[11px] font-medium text-[#14639B]'
const AUTOMATED = 'rounded-full bg-[#F1EEE6] px-2 py-0.5 text-[11px] font-medium text-[#5C574C]'

export default function PersonOutreach({ userId, emailEvents }: { userId: string; emailEvents: EmailEvent[] }) {
  const endpoint = `/api/admin/people/${userId}/outreach`
  const [entries, setEntries] = useState<OutreachEntry[]>([])
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    let live = true
    adminFetch<{ entries: OutreachEntry[] }>(endpoint)
      .then((data) => live && setEntries(data.entries ?? []))
      .catch((err) => {
        if (!live) return
        setUnavailable(err instanceof AdminFetchError && err.schemaMissing)
        setError(errorText(err))
      })
    return () => {
      live = false
    }
  }, [endpoint])

  const timeline = [
    ...entries.map((e) => ({ key: `m-${e.id}`, at: e.happened_at, manual: e, auto: null })),
    ...emailEvents.map((ev) => ({ key: `a-${ev.id}`, at: ev.sentAt, manual: null, auto: ev })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  const shown = showAll ? timeline : timeline.slice(0, 12)

  return (
    <section className={ADMIN_CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#17181A]">Outreach log</h2>
          <p className="text-xs text-[#8A857A]">Your notes on contact, alongside automated email activity.</p>
        </div>
        {!adding && !unavailable && (
          <button type="button" onClick={() => setAdding(true)} className={BTN_SECONDARY}>
            Add outreach
          </button>
        )}
      </div>
      {error && (
        <p className="mt-2 text-xs text-[#9C3226]" role="alert">
          {error}
        </p>
      )}
      {adding && (
        <OutreachForm
          endpoint={endpoint}
          onSaved={(entry) => {
            setEntries((prev) => [entry, ...prev])
            setAdding(false)
          }}
          onCancel={() => setAdding(false)}
        />
      )}
      {timeline.length === 0 ? (
        <p className="mt-3 text-sm text-[#8A857A]">No outreach or emails yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-[#E5E5E5]">
          {shown.map(({ key, at, manual, auto }) => (
            <li key={key} className="flex justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  <span className={manual ? MANUAL : AUTOMATED}>{manual ? 'Manual' : 'Automated'}</span>
                  <span className="min-w-0 truncate font-medium text-[#17181A]">
                    {manual ? OUTREACH_CHANNELS[manual.channel] ?? manual.channel : auto!.templateSlug}
                  </span>
                </p>
                {manual && <p className="mt-1 whitespace-pre-wrap break-words text-[#5C574C]">{manual.summary}</p>}
                <p className="mt-0.5 text-xs text-[#8A857A]">
                  {formatWhen(at)}
                  {manual && ` · ${OUTREACH_DIRECTIONS[manual.direction] ?? manual.direction}`}
                </p>
              </div>
              {auto && <span className="shrink-0 text-[#5C574C]">{outcomeFor(auto)}</span>}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-4 text-xs">
        {timeline.length > 12 && (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="text-[#14639B] underline">
            {showAll ? 'Show less' : `Show all ${timeline.length}`}
          </button>
        )}
        <Link href={`/app/admin/emails/activity?user_id=${encodeURIComponent(userId)}`} className="text-[#14639B] underline">
          View all email activity
        </Link>
      </div>
    </section>
  )
}
