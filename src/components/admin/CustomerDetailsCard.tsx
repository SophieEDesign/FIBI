'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ADMIN_CARD, adminFetch, BTN_PRIMARY, BTN_SECONDARY, errorText, Field, formatDay, TEXTAREA } from '@/components/admin/admin-ui'
import { CONSENT_SOURCE_LABELS } from '@/lib/admin-people-views'

export type CustomerDetails = {
  marketing_opt_in?: boolean
  marketing_opt_in_at?: string | null
  marketing_opt_in_source?: string | null
  email_suppressed?: boolean
  suppression?: { source: string; opted_out_at: string } | null
  signup_utm_source?: string | null
  signup_utm_medium?: string | null
  signup_utm_campaign?: string | null
  signup_utm_at?: string | null
  claim?: { id: string; status: string; claimant_handle: string | null; created_at: string } | null
}

const SUPPRESSION_LABELS: Record<string, string> = {
  unsubscribe: 'Unsubscribed',
  preferences: 'Turned off in preferences',
  complaint: 'Marked an email as spam',
  bounce: 'Email bounced',
  admin: 'Suppressed by an admin',
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2.5 text-sm sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-[#8A857A]">{label}</dt>
      <dd className="min-w-0 break-words text-[#17181A]">{children}</dd>
    </div>
  )
}

export default function CustomerDetailsCard({
  userId,
  details,
  schemaReady = true,
  onConsentRecorded,
}: {
  schemaReady?: boolean
  userId: string
  details: CustomerDetails
  onConsentRecorded: (at: string, source: string) => void
}) {
  const [recording, setRecording] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const d = details

  const record = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await adminFetch<{ marketing_opt_in_at: string; marketing_opt_in_source: string }>(
        `/api/admin/people/${userId}/consent`,
        'POST',
        { note }
      )
      onConsentRecorded(res.marketing_opt_in_at, res.marketing_opt_in_source)
      setRecording(false)
      setNote('')
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const canRecord = schemaReady && d.marketing_opt_in === true && !d.marketing_opt_in_at && !d.email_suppressed

  return (
    <section className={ADMIN_CARD}>
      <h2 className="text-base font-semibold text-[#17181A]">Customer details</h2>
      <dl className="mt-2 divide-y divide-[#E5E5E5]">
        <Row label="Signup source">
          {d.signup_utm_source || d.signup_utm_medium || d.signup_utm_campaign ? (
            <>
              {[d.signup_utm_source, d.signup_utm_medium, d.signup_utm_campaign].map((v) => v || '—').join(' / ')}
              {d.signup_utm_at && <span className="block text-xs text-[#8A857A]">Recorded {formatDay(d.signup_utm_at)}</span>}
            </>
          ) : (
            <span className="text-[#5C574C]">Not recorded</span>
          )}
        </Row>
        <Row label="Email updates">
          {d.marketing_opt_in ? 'Opted in' : 'Not opted in'}
          {d.marketing_opt_in &&
            (d.marketing_opt_in_at ? (
              <span className="block text-xs text-[#1E6B48]">
                Consent recorded {formatDay(d.marketing_opt_in_at)}
                {d.marketing_opt_in_source && ` · ${CONSENT_SOURCE_LABELS[d.marketing_opt_in_source] ?? d.marketing_opt_in_source}`}
              </span>
            ) : (
              <span className="block text-xs text-[#8C6500]">Consent not recorded</span>
            ))}
        </Row>
        <Row label="Suppression">
          {d.suppression
            ? `${SUPPRESSION_LABELS[d.suppression.source] ?? 'Suppressed'} · ${formatDay(d.suppression.opted_out_at)}`
            : d.email_suppressed
              ? 'Suppressed'
              : 'Not suppressed'}
        </Row>
        <Row label="Creator claim">
          {d.claim ? (
            <>
              {capitalise(d.claim.status)}
              {d.claim.claimant_handle && ` · ${d.claim.claimant_handle}`}{' '}
              <Link href="/app/admin/moderation?tab=claims" className="text-xs text-[#14639B] underline">
                View claims
              </Link>
            </>
          ) : (
            <span className="text-[#5C574C]">None</span>
          )}
        </Row>
      </dl>

      {canRecord && !recording && (
        <button type="button" onClick={() => setRecording(true)} className={`${BTN_SECONDARY} mt-3`}>
          Record consent
        </button>
      )}
      {canRecord && recording && (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            void record()
          }}
        >
          <Field label="How and when did they agree?">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              minLength={10}
              maxLength={2000}
              rows={3}
              required
              className={TEXTAREA}
            />
          </Field>
          {error && (
            <p className="text-xs text-[#9C3226]" role="alert">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={busy || note.trim().length < 10} className={BTN_PRIMARY}>
              {busy ? 'Saving…' : 'Save consent'}
            </button>
            <button type="button" onClick={() => setRecording(false)} className={BTN_SECONDARY}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
