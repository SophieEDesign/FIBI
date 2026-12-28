'use client'

import { useState } from 'react'
import { adminFetch, BTN_PRIMARY, BTN_SECONDARY, errorText, Field, INPUT, TEXTAREA } from '@/components/admin/admin-ui'
import {
  OUTREACH_CHANNELS,
  OUTREACH_DIRECTIONS,
  ukToday,
  type OutreachChannel,
  type OutreachDirection,
} from '@/lib/admin-people-views'

export type OutreachEntry = {
  id: string
  channel: OutreachChannel
  direction: OutreachDirection
  summary: string
  happened_at: string
}

export default function OutreachForm({
  endpoint,
  defaultChannel = 'email',
  onSaved,
  onCancel,
}: {
  endpoint: string
  defaultChannel?: OutreachChannel
  onSaved: (entry: OutreachEntry) => void
  onCancel: () => void
}) {
  const today = ukToday()
  const [channel, setChannel] = useState<OutreachChannel>(defaultChannel)
  const [direction, setDirection] = useState<OutreachDirection>('outbound')
  const [date, setDate] = useState(today)
  const [summary, setSummary] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      const { entry } = await adminFetch<{ entry: OutreachEntry }>(endpoint, 'POST', {
        channel,
        direction,
        summary,
        happened_at: date && date !== today ? new Date(`${date}T12:00:00`).toISOString() : undefined,
      })
      onSaved(entry)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <form
      className="mt-3 space-y-3 rounded-[14px] bg-[#FAF8F3] p-3 sm:p-4"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Channel">
          <select value={channel} onChange={(e) => setChannel(e.target.value as OutreachChannel)} className={INPUT}>
            {Object.entries(OUTREACH_CHANNELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="Direction">
          <select value={direction} onChange={(e) => setDirection(e.target.value as OutreachDirection)} className={INPUT}>
            {Object.entries(OUTREACH_DIRECTIONS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="Date">
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={INPUT} />
        </Field>
      </div>
      <Field label="Summary">
        <textarea value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={2000} rows={2} required className={TEXTAREA} />
      </Field>
      {error && (
        <p className="text-xs text-[#9C3226]" role="alert">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !summary.trim()} className={BTN_PRIMARY}>
          {busy ? 'Saving…' : 'Save outreach'}
        </button>
        <button type="button" onClick={onCancel} className={BTN_SECONDARY}>
          Cancel
        </button>
      </div>
    </form>
  )
}
