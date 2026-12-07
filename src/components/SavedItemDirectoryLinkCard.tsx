'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import type { ScoredExperienceMatch } from '@/lib/experiences/matching'
import { buildPublicDirectoryPrefillParams } from '@/lib/experiences/submissions'
import type { ExperienceMatchStatus, SavedItem } from '@/types/database'

interface LinkedSummary {
  id: string
  slug: string
  name: string
  where_label: string | null
}

export default function SavedItemDirectoryLinkCard({
  item,
  onUpdated,
}: {
  item: SavedItem
  onUpdated: (patch: Partial<SavedItem>) => void
}) {
  const [linkedExp, setLinkedExp] = useState<LinkedSummary | null>(null)
  const [candidate, setCandidate] = useState<ScoredExperienceMatch | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    const supabase = createClient()

    async function run() {
      if (item.experience_id) {
        setCandidate(null)
        const { data } = await supabase
          .from('experiences')
          .select('id, slug, name, where_label')
          .eq('id', item.experience_id)
          .eq('status', 'published')
          .maybeSingle()
        if (!cancelled) {
          setLinkedExp(data ? (data as LinkedSummary) : null)
        }
        return
      }

      setLinkedExp(null)
      if (item.experience_match_status === 'user_unlinked') {
        setCandidate(null)
        return
      }

      const hasSignals = Boolean(
        item.place_id ||
          item.official_url ||
          (item.latitude != null && item.longitude != null) ||
          item.place_name ||
          item.title
      )
      if (!hasSignals) return

      try {
        const res = await fetch('/api/experiences/match', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: item.place_name || item.title,
            venueName: item.venue_name || item.place_name,
            city: item.location_city,
            country: item.location_country,
            latitude: item.latitude,
            longitude: item.longitude,
            googlePlaceId: item.place_id,
            url: item.url,
            officialUrl: item.official_url,
            scheduleType: item.schedule_type,
            startDate: item.event_start_date,
            endDate: item.event_end_date,
            category: item.experience_kind,
          }),
        })
        if (!res.ok || cancelled) return
        const data = await res.json()

        if (
          data.decision === 'auto_link' &&
          data.topMatch &&
          !item.experience_match_status
        ) {
          const top: ScoredExperienceMatch = data.topMatch
          const patch = {
            experience_id: top.experienceId,
            experience_occurrence_id: top.occurrenceId ?? null,
            experience_match_status: 'linked' as ExperienceMatchStatus,
          }
          const { error } = await supabase
            .from('saved_items')
            .update(patch)
            .eq('id', item.id)
          if (!error && !cancelled) {
            onUpdated(patch)
          }
          return
        }

        if (data.decision === 'manual_review' && data.topMatch && !cancelled) {
          setCandidate(data.topMatch as ScoredExperienceMatch)
        }
      } catch {
        // Optional progressive enhancement
      }
    }

    void run()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    item.id,
    item.experience_id,
    item.experience_match_status,
    item.place_id,
    item.latitude,
    item.longitude,
    item.schedule_type,
    item.event_start_date,
  ])

  const acceptCandidate = async () => {
    if (!candidate) return
    setBusy(true)
    const patch = {
      experience_id: candidate.experienceId,
      experience_occurrence_id: candidate.occurrenceId ?? null,
      experience_match_status: 'linked' as ExperienceMatchStatus,
    }
    const { error } = await createClient()
      .from('saved_items')
      .update(patch)
      .eq('id', item.id)
    setBusy(false)
    if (!error) {
      setCandidate(null)
      onUpdated(patch)
    }
  }

  const dismissOrUnlink = async () => {
    setBusy(true)
    const patch = {
      experience_id: null,
      experience_occurrence_id: null,
      experience_match_status: 'user_unlinked' as ExperienceMatchStatus,
    }
    const { error } = await createClient()
      .from('saved_items')
      .update(patch)
      .eq('id', item.id)
    setBusy(false)
    if (!error) {
      setLinkedExp(null)
      setCandidate(null)
      onUpdated(patch)
    }
  }

  if (linkedExp) {
    return (
      <div className="rounded-xl border border-sky-200 bg-sky-50/60 px-4 py-3 text-sm text-gray-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium text-gray-900">
            Linked to directory:{' '}
            <Link
              href={`/discover/${linkedExp.slug}`}
              className="text-sky-700 hover:underline"
            >
              {linkedExp.name}
            </Link>
          </p>
          <p className="text-xs text-gray-600 mt-0.5">
            Your link, screenshot and notes stay private. Directory figures help seed your cost estimate.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={dismissOrUnlink}
          className="text-xs text-gray-500 hover:text-gray-800"
        >
          Unlink
        </button>
      </div>
    )
  }

  const suggestParams = buildPublicDirectoryPrefillParams(item).toString()
  const suggestHref = suggestParams ? `/discover/submit?${suggestParams}` : '/discover/submit'

  if (!candidate) {
    if (!item.place_name && !item.title) return null
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50/70 px-4 py-2.5 text-xs text-gray-600">
        <span>Private save — only visible to you.</span>
        <Link href={suggestHref} className="font-medium text-sky-700 hover:underline shrink-0">
          Suggest for public directory
        </Link>
      </div>
    )
  }

  if (candidate.relation === 'event_at_venue') {
    return (
      <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-gray-600">
          Held at{' '}
          <Link href={`/discover/${candidate.slug}`} className="font-medium text-sky-700 hover:underline">
            {candidate.name}
          </Link>
          . Kept separate as its own event so venue prices are not mixed in.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={dismissOrUnlink}
          className="text-xs text-gray-500 hover:text-gray-800"
        >
          Dismiss
        </button>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-800 space-y-2">
      <p className="font-medium text-gray-900">
        Match with{' '}
        <Link href={`/discover/${candidate.slug}`} className="text-sky-700 hover:underline">
          {candidate.name}
        </Link>
        {candidate.whereLabel ? ` (${candidate.whereLabel})` : ''}?
      </p>
      <p className="text-xs text-gray-600">
        Linking loads typical ticket and parking estimates while keeping your saved link and notes private.
      </p>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={acceptCandidate}
          className="rounded-full bg-sky-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-600 disabled:opacity-60"
        >
          Link to directory place
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={dismissOrUnlink}
          className="rounded-full border border-gray-300 bg-white px-3.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
        >
          Keep separate
        </button>
      </div>
    </div>
  )
}
