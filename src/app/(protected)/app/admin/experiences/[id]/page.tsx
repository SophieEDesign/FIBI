'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'
import GooglePlacesInput from '@/components/GooglePlacesInput'
import AdminConfirmDialog from '@/components/admin/AdminConfirmDialog'
import { CATEGORY_LABELS, CATEGORY_ORDER } from '@/lib/discover/types'
import { formatGbp } from '@/lib/costing/currency'
import {
  assessContentReadiness,
  readinessLabel,
  type ContentReadiness,
} from '@/lib/experiences/content-readiness'
import type {
  Experience,
  ExperienceAffiliateLink,
  ExperienceMedia,
  ExperienceMediaCandidate,
  ExperienceMediaLicense,
  ExperienceOccurrence,
  ExperiencePriceSource,
  ExperienceStatus,
} from '@/types/database'

const MONTHS = [
  { num: 1, label: 'Jan' },
  { num: 2, label: 'Feb' },
  { num: 3, label: 'Mar' },
  { num: 4, label: 'Apr' },
  { num: 5, label: 'May' },
  { num: 6, label: 'Jun' },
  { num: 7, label: 'Jul' },
  { num: 8, label: 'Aug' },
  { num: 9, label: 'Sep' },
  { num: 10, label: 'Oct' },
  { num: 11, label: 'Nov' },
  { num: 12, label: 'Dec' },
]

function penceToPoundsInput(pence: number | null | undefined): string {
  if (pence == null) return ''
  return (pence / 100).toString()
}

function poundsInputToPence(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.round(n * 100)
}

type VenueSummary = { id: string; slug: string; name: string; where_label: string | null; experience_type: string }

export default function AdminExperienceEditorPage() {
  const router = useRouter()
  const params = useParams()
  const expId = typeof params?.id === 'string' ? params.id : null

  const [exp, setExp] = useState<Experience | null>(null)
  const [occurrences, setOccurrences] = useState<ExperienceOccurrence[]>([])
  const [media, setMedia] = useState<ExperienceMedia[]>([])
  const [mediaCandidates, setMediaCandidates] = useState<ExperienceMediaCandidate[]>([])
  const [priceSources, setPriceSources] = useState<ExperiencePriceSource[]>([])
  const [affiliates, setAffiliates] = useState<ExperienceAffiliateLink[]>([])
  const [venues, setVenues] = useState<VenueSummary[]>([])
  const [readiness, setReadiness] = useState<ContentReadiness | null>(null)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [validatingUrl, setValidatingUrl] = useState(false)
  const [verifyingDates, setVerifyingDates] = useState(false)
  const [enriching, setEnriching] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Pounds string inputs so blank stays null (unknown) rather than 0 (free)
  const [adultPounds, setAdultPounds] = useState('')
  const [childPounds, setChildPounds] = useState('')
  const [parkingPounds, setParkingPounds] = useState('')
  const [foodPounds, setFoodPounds] = useState('')
  const [stayPounds, setStayPounds] = useState('')
  const [extraPounds, setExtraPounds] = useState('')

  // New occurrence form
  const [occLabel, setOccLabel] = useState('')
  const [occStart, setOccStart] = useState('')
  const [occEnd, setOccEnd] = useState('')
  const [occBookingUrl, setOccBookingUrl] = useState('')
  const [occAdultPounds, setOccAdultPounds] = useState('')

  // New media form
  const [mediaUrl, setMediaUrl] = useState('')
  const [mediaLicense, setMediaLicense] = useState<ExperienceMediaLicense>('fibi_owned')
  const [mediaPhotographer, setMediaPhotographer] = useState('')
  const [mediaSourceName, setMediaSourceName] = useState('')
  const [mediaSourceUrl, setMediaSourceUrl] = useState('')
  const [mediaLicenseUrl, setMediaLicenseUrl] = useState('')

  // New affiliate link form
  const [affPartner, setAffPartner] = useState('')
  const [affDestUrl, setAffDestUrl] = useState('')
  const [affTracking, setAffTracking] = useState('')
  const [affDisclosure, setAffDisclosure] = useState('')

  const load = useCallback(async () => {
    if (!expId) return
    setLoading(true)
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/experiences/${expId}`, {
        credentials: 'include',
        headers,
      })
      if (!res.ok) throw new Error('Failed to load experience')
      const data = await res.json()
      const loaded: Experience = data.experience
      setExp(loaded)
      setOccurrences(data.occurrences || [])
      setMedia(data.media || [])
      setMediaCandidates(data.media_candidates || [])
      setPriceSources(data.price_sources || [])
      setAffiliates(data.affiliate_links || [])
      setVenues(data.venues || [])
      setReadiness(data.readiness ?? null)

      setAdultPounds(penceToPoundsInput(loaded.adult_ticket_pence))
      setChildPounds(penceToPoundsInput(loaded.child_ticket_pence))
      setParkingPounds(penceToPoundsInput(loaded.parking_pence))
      setFoodPounds(penceToPoundsInput(loaded.food_per_person_day_pence))
      setStayPounds(penceToPoundsInput(loaded.stay_per_night_pence))
      setExtraPounds(penceToPoundsInput(loaded.extra_spend_pence))
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setLoading(false)
    }
  }, [expId])

  useEffect(() => {
    void load()
  }, [load])

  const updateField = <K extends keyof Experience>(key: K, value: Experience[K]) => {
    setExp((prev) => (prev ? { ...prev, [key]: value } : prev))
  }

  const toggleTransport = (mode: Experience['supported_transport'][number]) => {
    if (!exp) return
    const next = exp.supported_transport.includes(mode)
      ? exp.supported_transport.filter((m) => m !== mode)
      : [...exp.supported_transport, mode]
    if (next.length > 0) updateField('supported_transport', next)
  }

  const toggleMonth = (month: number) => {
    if (!exp) return
    const next = exp.recurring_months.includes(month)
      ? exp.recurring_months.filter((m) => m !== month)
      : [...exp.recurring_months, month].sort((a, b) => a - b)
    updateField('recurring_months', next)
  }

  const saveExperience = async (statusOverride?: ExperienceStatus) => {
    if (!exp || !expId) return
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/experiences/${expId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...exp,
          status: statusOverride ?? exp.status,
          adult_ticket_pence: poundsInputToPence(adultPounds),
          child_ticket_pence: poundsInputToPence(childPounds),
          parking_pence: poundsInputToPence(parkingPounds),
          food_per_person_day_pence: poundsInputToPence(foodPounds),
          stay_per_night_pence: poundsInputToPence(stayPounds),
          extra_spend_pence: poundsInputToPence(extraPounds),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        if (data.readiness) setReadiness(data.readiness)
        throw new Error(data.error || 'Failed to save')
      }
      setExp(data.experience)
      setMessage(statusOverride === 'published' ? 'Published.' : 'Saved.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setSaving(false)
    }
  }

  const validateOfficialUrl = async (override = false) => {
    if (!expId) return
    setValidatingUrl(true)
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/experiences/${expId}/validate-url`, {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(override ? { override: true } : { url: exp?.official_url }),
      })
      const data = await res.json()
      if (!res.ok && !data.experience) throw new Error(data.error || 'URL check failed')
      if (data.experience) setExp(data.experience)
      setMessage(
        override
          ? 'URL override saved. You can publish once other facts are ready.'
          : data.check_status === 'ok'
            ? 'Official URL looks good.'
            : data.error || `URL check: ${data.check_status}`
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setValidatingUrl(false)
    }
  }

  const verifyDatesToday = async () => {
    if (!expId) return
    setVerifyingDates(true)
    setError(null)
    try {
      await saveExperience()
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/experiences/${expId}/verify-dates`, {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to verify dates')
      setExp(data.experience)
      setMessage('Dates marked as checked today.')
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setVerifyingDates(false)
    }
  }

  const promoteCandidate = async (candidateId: string) => {
    if (!expId) return
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/experiences/${expId}/promote-media`, {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidate_id: candidateId,
          license_type: mediaLicense,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not promote image')
      setMessage('Image promoted to licensed media.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    }
  }

  const verifyPriceToday = async () => {
    if (!expId) return
    setVerifying(true)
    setError(null)
    try {
      await saveExperience()
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/experiences/${expId}/verify-price`, {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_type: exp?.price_source || 'official_site',
          source_url: exp?.price_source_url || exp?.official_url || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to verify price')
      setExp(data.experience)
      setPriceSources((prev) => [data.price_source, ...prev])
      setMessage('Price marked as checked today.')
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setVerifying(false)
    }
  }

  const reEnrich = async () => {
    if (!expId) return
    setEnriching(true)
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/experiences/bulk-enrich', {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [expId], applyEmptyOnly: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Enrichment failed')
      const result = Array.isArray(data.results) ? data.results[0] : null
      await load()
      if (result?.status === 'updated') {
        setMessage(`Filled: ${(result.filled || []).join(', ') || 'a few empty fields'}.`)
      } else if (result?.status === 'no_empty_fields') {
        setMessage('Nothing empty to fill. Suggestions were not applied over existing copy.')
      } else {
        setMessage(result?.reason || result?.status || 'Enrichment finished.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setEnriching(false)
    }
  }

  const addOccurrence = async () => {
    if (!expId || !occStart) return
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/experiences/${expId}/occurrences`, {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: occLabel || null,
          start_date: occStart,
          end_date: occEnd || null,
          booking_url: occBookingUrl || null,
          adult_ticket_pence: poundsInputToPence(occAdultPounds),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to add date')
      setOccurrences((prev) => [...prev, data.occurrence])
      setOccLabel('')
      setOccStart('')
      setOccEnd('')
      setOccBookingUrl('')
      setOccAdultPounds('')
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    }
  }

  const removeOccurrence = async (occurrenceId: string) => {
    if (!expId) return
    const headers = await getAdminAuthHeaders()
    const res = await fetch(`/api/admin/experiences/${expId}/occurrences?occurrenceId=${occurrenceId}`, {
      method: 'DELETE',
      credentials: 'include',
      headers,
    })
    if (res.ok) {
      setOccurrences((prev) => prev.filter((o) => o.id !== occurrenceId))
    }
  }

  const addMedia = async () => {
    if (!expId || !mediaUrl.trim()) return
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/experiences/${expId}/media`, {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_url: mediaUrl,
          license_type: mediaLicense,
          photographer_name: mediaPhotographer || null,
          source_name: mediaSourceName || null,
          source_url: mediaSourceUrl || null,
          license_url: mediaLicenseUrl || null,
          display_order: media.length,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to add photo')
      setMedia((prev) => [...prev, data.media])
      setMediaUrl('')
      setMediaPhotographer('')
      setMediaSourceName('')
      setMediaSourceUrl('')
      setMediaLicenseUrl('')
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    }
  }

  const removeMedia = async (mediaId: string) => {
    if (!expId) return
    const headers = await getAdminAuthHeaders()
    const res = await fetch(`/api/admin/experiences/${expId}/media?mediaId=${mediaId}`, {
      method: 'DELETE',
      credentials: 'include',
      headers,
    })
    if (res.ok) setMedia((prev) => prev.filter((m) => m.id !== mediaId))
  }

  const addAffiliate = async () => {
    if (!expId || !affPartner.trim() || !affDestUrl.trim()) return
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/experiences/${expId}/affiliates`, {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partner_name: affPartner,
          destination_url: affDestUrl,
          tracking_param_template: affTracking || null,
          disclosure_text: affDisclosure || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to add partner link')
      setAffiliates((prev) => [data.affiliate_link, ...prev])
      updateField('has_affiliate_link', true)
      setAffPartner('')
      setAffDestUrl('')
      setAffTracking('')
      setAffDisclosure('')
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    }
  }

  const removeAffiliate = async (linkId: string) => {
    if (!expId) return
    const headers = await getAdminAuthHeaders()
    const res = await fetch(`/api/admin/experiences/${expId}/affiliates?linkId=${linkId}`, {
      method: 'DELETE',
      credentials: 'include',
      headers,
    })
    if (res.ok) {
      setAffiliates((prev) => prev.filter((a) => a.id !== linkId))
    }
  }

  const archiveOrDelete = async () => {
    if (!expId) return
    const headers = await getAdminAuthHeaders()
    const res = await fetch(`/api/admin/experiences/${expId}`, {
      method: 'DELETE',
      credentials: 'include',
      headers,
    })
    if (res.ok) {
      router.push('/app/admin/experiences')
    }
  }

  const labelCls = 'block text-xs font-medium text-[#5C574C] mb-1'
  const inputCls =
    'w-full rounded-lg border border-[#E5E5E5] bg-white px-3 py-2 text-sm text-[#17181A] focus:border-[#2E9EE8] focus:outline-none'
  const cardCls =
    'rounded-[14px] border border-[#E5E5E5] bg-white p-5 space-y-4 shadow-[0_1px_2px_rgba(26,26,24,0.04)]'

  if (loading) {
    return <div className="p-8 text-sm text-[#8A857A]">Loading…</div>
  }
  if (!exp) {
    return <div className="p-8 text-sm text-[#9C3226]">Experience not found.</div>
  }

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/app/admin/experiences" className="text-xs text-[#14639B] hover:underline">
              ← Back to experiences
            </Link>
            <h1 className="mt-1 text-2xl font-semibold text-[#17181A]">{exp.name}</h1>
            <p className="text-xs text-[#8A857A]">
              Status: <span className="font-medium capitalize">{exp.status.replace('_', ' ')}</span>
              {exp.status === 'published' ? (
                <>
                  {' '}
                  ·{' '}
                  <Link href={`/discover/${exp.slug}`} target="_blank" className="text-[#14639B] hover:underline">
                    View on Discover
                  </Link>
                </>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => saveExperience()}
              disabled={saving}
              className="rounded-full border border-[#E5E5E5] bg-white px-4 py-2 text-sm font-medium text-[#17181A] hover:bg-[#F5F2EC] disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            {exp.status !== 'published' ? (
              <button
                type="button"
                onClick={() => saveExperience('published')}
                disabled={saving}
                className="rounded-full bg-[#2E9EE8] px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                Save &amp; publish
              </button>
            ) : (
              <button
                type="button"
                onClick={() => saveExperience('archived')}
                disabled={saving}
                className="rounded-full border border-[#E5E5E5] bg-white px-4 py-2 text-sm text-[#5C574C] hover:bg-[#F5F2EC]"
              >
                Archive
              </button>
            )}
            <button
              type="button"
              onClick={reEnrich}
              disabled={enriching || !(exp.official_url || exp.booking_url)}
              className="rounded-full border border-[#2E9EE8] px-4 py-2 text-sm font-medium text-[#2E9EE8] hover:bg-[#2E9EE8]/10 disabled:opacity-60"
            >
              {enriching ? 'Enriching…' : 'Re-enrich empty fields'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="rounded-full px-3 py-2 text-xs text-[#9C3226] hover:underline"
            >
              {exp.status === 'published' ? 'Unpublish' : 'Delete draft'}
            </button>
          </div>
        </div>

        {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="text-sm text-[#9C3226]">{error}</p> : null}

        {(() => {
          const live = assessContentReadiness({
            ...exp,
            hasLicensedMedia: media.length > 0,
            hasOccurrence: occurrences.some((o) => o.status !== 'past'),
          })
          const shown = readiness ?? live
          return (
            <section className={cardCls}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#17181A]">Content readiness</h2>
                  <p className="text-xs text-[#8A857A]">
                    Publish needs the facts below. Unknown prices are fine once marked checked.
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    shown.ready
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-[#FEF6DF] text-[#8C6500]'
                  }`}
                >
                  {readinessLabel(shown)} · {shown.score}%
                </span>
              </div>
              {shown.blockers.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#9C3226]">
                  {shown.blockers.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              ) : null}
              {shown.warnings.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#8C6500]">
                  {shown.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          )
        })()}

        {/* 1. Core Identity & Taxonomy */}
        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">Details &amp; category</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Name</label>
              <input
                className={inputCls}
                value={exp.name}
                onChange={(e) => updateField('name', e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Public slug</label>
              <input
                className={inputCls}
                value={exp.slug}
                onChange={(e) => updateField('slug', e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Category</label>
              <select
                className={inputCls}
                value={exp.category}
                onChange={(e) => updateField('category', e.target.value as Experience['category'])}
              >
                {CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Entity type</label>
              <select
                className={inputCls}
                value={exp.experience_type}
                onChange={(e) =>
                  updateField('experience_type', e.target.value as Experience['experience_type'])
                }
              >
                <option value="place">Place or attraction</option>
                <option value="venue">Multi-event venue</option>
                <option value="event">Single event or show</option>
                <option value="series">Recurring festival or series</option>
                <option value="stay">Stay or cottage</option>
                <option value="activity">Activity</option>
                <option value="destination">Destination</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Hosted at venue (for separate events at one venue)</label>
              <select
                className={inputCls}
                value={exp.venue_experience_id || ''}
                onChange={(e) => updateField('venue_experience_id', e.target.value || null)}
              >
                <option value="">Standalone place / not hosted inside another venue</option>
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.where_label || v.experience_type})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <label className="inline-flex items-center gap-2 text-sm text-[#17181A]">
                <input
                  type="checkbox"
                  checked={exp.featured}
                  onChange={(e) => updateField('featured', e.target.checked)}
                />
                Feature near the top of Discover
              </label>
            </div>
          </div>

          <div>
            <label className={labelCls}>Short summary (shown on Discover cards)</label>
            <textarea
              rows={2}
              className={inputCls}
              value={exp.summary || ''}
              onChange={(e) => updateField('summary', e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Longer description (optional)</label>
            <textarea
              rows={3}
              className={inputCls}
              value={exp.description || ''}
              onChange={(e) => updateField('description', e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Source verification (required to publish)</label>
            <textarea
              rows={2}
              className={inputCls}
              value={exp.source_verification || ''}
              onChange={(e) => updateField('source_verification', e.target.value || null)}
              placeholder="How you checked the facts — e.g. Official site Dec 2026"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Official website URL</label>
              <input
                className={inputCls}
                value={exp.official_url || ''}
                onChange={(e) => updateField('official_url', e.target.value)}
                placeholder="https://…"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => validateOfficialUrl(false)}
                  disabled={validatingUrl || !exp.official_url}
                  className="rounded-full border border-[#E5E5E5] px-3 py-1 text-xs font-medium text-[#17181A] hover:bg-[#F5F2EC] disabled:opacity-60"
                >
                  {validatingUrl ? 'Checking…' : 'Validate URL'}
                </button>
                <button
                  type="button"
                  onClick={() => validateOfficialUrl(true)}
                  disabled={validatingUrl}
                  className="rounded-full border border-[#E5E5E5] px-3 py-1 text-xs text-[#5C574C] hover:bg-[#F5F2EC] disabled:opacity-60"
                >
                  Override URL check
                </button>
              </div>
              {exp.official_url_check_status ? (
                <p className="mt-1 text-xs text-[#8A857A]">
                  Last check: {exp.official_url_check_status}
                  {exp.official_url_checked_at
                    ? ` · ${new Date(exp.official_url_checked_at).toLocaleDateString('en-GB')}`
                    : ''}
                  {exp.official_url_override ? ' · override on' : ''}
                </p>
              ) : null}
            </div>
            <div>
              <label className={labelCls}>Direct booking URL (optional)</label>
              <input
                className={inputCls}
                value={exp.booking_url || ''}
                onChange={(e) => updateField('booking_url', e.target.value)}
                placeholder="https://…"
              />
            </div>
            <div>
              <label className={labelCls}>Source attribution</label>
              <input
                className={inputCls}
                value={exp.source_attribution || ''}
                onChange={(e) => updateField('source_attribution', e.target.value)}
                placeholder="e.g. Official venue site"
              />
            </div>
          </div>
        </section>

        {/* 2. Location */}
        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">Location &amp; coordinates</h2>
          <GooglePlacesInput
            value={exp.venue_name || exp.name}
            manualCity={exp.city || ''}
            manualCountry={exp.country || 'United Kingdom'}
            onChange={(selected) => {
              if (!selected) return
              setExp((prev) =>
                prev
                  ? {
                      ...prev,
                      venue_name: selected.place_name || prev.venue_name,
                      google_place_id: selected.place_id || prev.google_place_id,
                      latitude: selected.latitude,
                      longitude: selected.longitude,
                      formatted_address: selected.formatted_address || prev.formatted_address,
                      city: selected.city || prev.city,
                      country: selected.country || prev.country,
                      where_label: prev.where_label || selected.city || prev.country,
                    }
                  : prev
              )
            }}
            onManualCityChange={(c) => updateField('city', c)}
            onManualCountryChange={(c) => updateField('country', c)}
          />
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className={labelCls}>Display area (e.g. Dorset)</label>
              <input
                className={inputCls}
                value={exp.where_label || ''}
                onChange={(e) => updateField('where_label', e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Latitude</label>
              <input
                type="number"
                step="any"
                className={inputCls}
                value={exp.latitude ?? ''}
                onChange={(e) =>
                  updateField('latitude', e.target.value === '' ? null : Number(e.target.value))
                }
              />
            </div>
            <div>
              <label className={labelCls}>Longitude</label>
              <input
                type="number"
                step="any"
                className={inputCls}
                value={exp.longitude ?? ''}
                onChange={(e) =>
                  updateField('longitude', e.target.value === '' ? null : Number(e.target.value))
                }
              />
            </div>
            <div>
              <label className={labelCls}>Google Place ID</label>
              <input
                className={inputCls}
                value={exp.google_place_id || ''}
                onChange={(e) => updateField('google_place_id', e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-[#17181A]">
              <input
                type="checkbox"
                checked={exp.road_estimate_reliable}
                onChange={(e) => updateField('road_estimate_reliable', e.target.checked)}
              />
              UK road distance estimate is reliable
            </label>
            <div className="flex items-center gap-3 text-sm text-[#5C574C]">
              <span>Transport:</span>
              {(['car', 'train', 'coach', 'ferry', 'flight'] as const).map((m) => (
                <label key={m} className="inline-flex items-center gap-1 capitalize">
                  <input
                    type="checkbox"
                    checked={exp.supported_transport.includes(m)}
                    onChange={() => toggleTransport(m)}
                  />
                  {m}
                </label>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Availability & Event Occurrences */}
        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">Availability &amp; event runs</h2>
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className={labelCls}>Schedule</label>
              <select
                className={inputCls}
                value={exp.schedule_type}
                onChange={(e) =>
                  updateField('schedule_type', e.target.value as Experience['schedule_type'])
                }
              >
                <option value="permanent">Permanent (open any day)</option>
                <option value="recurring">Recurring (seasonal / periodic)</option>
                <option value="fixed">Fixed dates</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Typical nights away</label>
              <input
                type="number"
                min={0}
                max={60}
                className={inputCls}
                value={exp.default_nights}
                onChange={(e) => updateField('default_nights', Number(e.target.value) || 0)}
              />
            </div>
            {exp.schedule_type === 'fixed' ? (
              <>
                <div>
                  <label className={labelCls}>Start date</label>
                  <input
                    type="date"
                    className={inputCls}
                    value={exp.start_date || ''}
                    onChange={(e) => updateField('start_date', e.target.value || null)}
                  />
                </div>
                <div>
                  <label className={labelCls}>End date</label>
                  <input
                    type="date"
                    className={inputCls}
                    value={exp.end_date || ''}
                    onChange={(e) => updateField('end_date', e.target.value || null)}
                  />
                </div>
              </>
            ) : null}
          </div>

          {exp.schedule_type === 'recurring' ? (
            <div className="space-y-3">
              <div>
                <label className={labelCls}>Recurrence note</label>
                <input
                  className={inputCls}
                  value={exp.recurrence_note || ''}
                  onChange={(e) => updateField('recurrence_note', e.target.value)}
                  placeholder="e.g. Runs every August."
                />
              </div>
              <div>
                <p className={labelCls}>Months active (leave unticked if all year)</p>
                <div className="flex flex-wrap gap-2">
                  {MONTHS.map((m) => (
                    <button
                      key={m.num}
                      type="button"
                      onClick={() => toggleMonth(m.num)}
                      className={`rounded-full border px-3 py-1 text-xs ${
                        exp.recurring_months.includes(m.num)
                          ? 'border-[#2E9EE8] bg-[#E4F4FE] font-medium text-[#14639B]'
                          : 'border-[#E5E5E5] text-[#5C574C]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={verifyDatesToday}
              disabled={verifyingDates}
              className="rounded-full border border-[#E5E5E5] px-3 py-1.5 text-xs font-medium text-[#17181A] hover:bg-[#F5F2EC] disabled:opacity-60"
            >
              {verifyingDates ? 'Checking dates…' : 'Mark dates checked today'}
            </button>
            {exp.dates_verified_at ? (
              <span className="text-xs text-[#8A857A]">
                Dates checked {new Date(exp.dates_verified_at).toLocaleDateString('en-GB')}
              </span>
            ) : (
              <span className="text-xs text-[#8A857A]">Needed for dated or event experiences before publish.</span>
            )}
          </div>

          <div className="border-t border-[#E5E5E5] pt-4">
            <p className="text-sm font-medium text-[#17181A]">Dated occurrences (shows, weekends or editions)</p>
            <p className="text-xs text-[#8A857A]">
              Add multiple dates for this event without merging separate events at the same venue.
            </p>
            {occurrences.length > 0 ? (
              <ul className="mt-3 divide-y divide-[#E5E5E5] text-sm">
                {occurrences.map((o) => (
                  <li key={o.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-medium text-[#17181A]">
                        {o.label || 'Scheduled run'}
                      </span>{' '}
                      <span className="text-[#5C574C]">
                        · {o.start_date}
                        {o.end_date && o.end_date !== o.start_date ? ` to ${o.end_date}` : ''}
                      </span>
                      {o.adult_ticket_pence != null ? (
                        <span className="ml-2 text-xs text-[#8A857A]">
                          Adult {formatGbp(o.adult_ticket_pence)}
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeOccurrence(o.id)}
                      className="text-xs text-[#9C3226] hover:underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="mt-3 grid gap-2 sm:grid-cols-5">
              <input
                className={inputCls}
                placeholder="Label (e.g. Saturday matinee)"
                value={occLabel}
                onChange={(e) => setOccLabel(e.target.value)}
              />
              <input
                type="date"
                className={inputCls}
                value={occStart}
                onChange={(e) => setOccStart(e.target.value)}
              />
              <input
                type="date"
                className={inputCls}
                value={occEnd}
                onChange={(e) => setOccEnd(e.target.value)}
              />
              <input
                className={inputCls}
                placeholder="Adult £ (optional)"
                value={occAdultPounds}
                onChange={(e) => setOccAdultPounds(e.target.value)}
              />
              <button
                type="button"
                onClick={addOccurrence}
                disabled={!occStart}
                className="rounded-lg border border-[#E5E5E5] bg-[#F5F2EC] px-3 py-2 text-xs font-medium text-[#17181A] hover:bg-[#EAE5DC] disabled:opacity-50"
              >
                Add date
              </button>
            </div>
          </div>
        </section>

        {/* 4. Canonical Pricing & Verification */}
        <section className={cardCls}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#17181A]">Canonical pricing (GBP)</h2>
              <p className="text-xs text-[#8A857A]">
                Leave a field blank when unknown — never enter 0 unless it is genuinely free.
              </p>
            </div>
            <button
              type="button"
              onClick={verifyPriceToday}
              disabled={verifying}
              className="rounded-full border border-[#2E9EE8] bg-[#E4F4FE] px-3.5 py-1.5 text-xs font-medium text-[#14639B] hover:opacity-90 disabled:opacity-60"
            >
              {verifying ? 'Recording…' : 'Mark prices checked today'}
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Adult ticket (£)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className={inputCls}
                value={adultPounds}
                onChange={(e) => setAdultPounds(e.target.value)}
                placeholder="Blank = unknown"
              />
            </div>
            <div>
              <label className={labelCls}>Child ticket (£)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className={inputCls}
                value={childPounds}
                onChange={(e) => setChildPounds(e.target.value)}
                placeholder="Blank = unknown"
              />
            </div>
            <div>
              <label className={labelCls}>Parking (£)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className={inputCls}
                value={parkingPounds}
                onChange={(e) => setParkingPounds(e.target.value)}
                placeholder="Blank = unknown"
              />
            </div>
            <div>
              <label className={labelCls}>Food per person / day (£)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className={inputCls}
                value={foodPounds}
                onChange={(e) => setFoodPounds(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Stay per room / night (£)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className={inputCls}
                value={stayPounds}
                onChange={(e) => setStayPounds(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Typical extra spend (£)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className={inputCls}
                value={extraPounds}
                onChange={(e) => setExtraPounds(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className={labelCls}>Free under age</label>
              <input
                type="number"
                min={0}
                max={18}
                className={inputCls}
                value={exp.age_free_under ?? ''}
                onChange={(e) =>
                  updateField('age_free_under', e.target.value === '' ? null : Number(e.target.value))
                }
              />
            </div>
            <div>
              <label className={labelCls}>Adult price from age</label>
              <input
                type="number"
                min={1}
                max={25}
                className={inputCls}
                value={exp.age_adult_from ?? ''}
                onChange={(e) =>
                  updateField('age_adult_from', e.target.value === '' ? null : Number(e.target.value))
                }
              />
            </div>
            <div>
              <label className={labelCls}>Price status</label>
              <select
                className={inputCls}
                value={exp.price_status}
                onChange={(e) =>
                  updateField('price_status', e.target.value as Experience['price_status'])
                }
              >
                <option value="estimated">Estimated</option>
                <option value="exact">Exact</option>
                <option value="free">Free</option>
                <option value="unknown">Unknown</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Price source</label>
              <select
                className={inputCls}
                value={exp.price_source || 'editorial'}
                onChange={(e) =>
                  updateField('price_source', e.target.value as Experience['price_source'])
                }
              >
                <option value="editorial">Editorial</option>
                <option value="official_site">Official site</option>
                <option value="community_verified">Community verified</option>
                <option value="provider">Provider</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>What the price covers (plain words)</label>
              <input
                className={inputCls}
                value={exp.price_note || ''}
                onChange={(e) => updateField('price_note', e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Price verification URL</label>
              <input
                className={inputCls}
                value={exp.price_source_url || ''}
                onChange={(e) => updateField('price_source_url', e.target.value)}
                placeholder="https://…"
              />
            </div>
          </div>

          {priceSources.length > 0 ? (
            <div className="border-t border-[#E5E5E5] pt-3 text-xs text-[#8A857A]">
              Last checked:{' '}
              {new Date(priceSources[0].verified_at).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}{' '}
              ({priceSources[0].source_type.replace('_', ' ')})
            </div>
          ) : null}
        </section>

        {exp.experience_type === 'stay' || exp.category === 'places_to_stay' ? (
          <section className={cardCls}>
            <div>
              <h2 className="text-base font-semibold text-[#17181A]">Places to stay</h2>
              <p className="text-xs text-[#8A857A]">
                Room or unit rates only — not admission tickets. Keep rates blank until verified.
                Indicative rates are not live availability.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Property type</label>
                <input
                  className={inputCls}
                  value={exp.accommodation_type || ''}
                  onChange={(e) => updateField('accommodation_type', e.target.value || null)}
                  placeholder="Hotel / distinctive stay"
                />
              </div>
              <div>
                <label className={labelCls}>Rate basis</label>
                <input
                  className={inputCls}
                  value={exp.rate_basis || ''}
                  onChange={(e) => updateField('rate_basis', e.target.value || null)}
                  placeholder="Room/unit per night"
                />
              </div>
              <div>
                <label className={labelCls}>Min nights</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  className={inputCls}
                  value={exp.min_nights ?? ''}
                  onChange={(e) =>
                    updateField('min_nights', e.target.value === '' ? null : Number(e.target.value))
                  }
                />
              </div>
              <div>
                <label className={labelCls}>Max occupancy</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  className={inputCls}
                  value={exp.max_occupancy ?? ''}
                  onChange={(e) =>
                    updateField(
                      'max_occupancy',
                      e.target.value === '' ? null : Number(e.target.value)
                    )
                  }
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-sm text-[#5C574C]">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={exp.family_friendly === true}
                  onChange={(e) => updateField('family_friendly', e.target.checked ? true : null)}
                />
                Family friendly
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={exp.adults_only === true}
                  onChange={(e) => updateField('adults_only', e.target.checked ? true : null)}
                />
                Adults only
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={exp.pets_allowed === true}
                  onChange={(e) => updateField('pets_allowed', e.target.checked ? true : null)}
                />
                Pets allowed
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={exp.breakfast_included === true}
                  onChange={(e) =>
                    updateField('breakfast_included', e.target.checked ? true : null)
                  }
                />
                Breakfast included
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Seasonal availability</label>
                <input
                  className={inputCls}
                  value={exp.seasonal_availability || ''}
                  onChange={(e) => updateField('seasonal_availability', e.target.value || null)}
                />
              </div>
              <div>
                <label className={labelCls}>Image permission status</label>
                <input
                  className={inputCls}
                  value={exp.image_permission_status || ''}
                  onChange={(e) =>
                    updateField('image_permission_status', e.target.value || null)
                  }
                />
              </div>
              <div>
                <label className={labelCls}>Rate source URL</label>
                <input
                  className={inputCls}
                  value={exp.rate_source_url || ''}
                  onChange={(e) => updateField('rate_source_url', e.target.value || null)}
                  placeholder="https://…"
                />
              </div>
              <div>
                <label className={labelCls}>Rate checked on</label>
                <input
                  type="date"
                  className={inputCls}
                  value={exp.rate_checked_on || ''}
                  onChange={(e) => updateField('rate_checked_on', e.target.value || null)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Facilities (comma-separated)</label>
                <input
                  className={inputCls}
                  value={(exp.facilities || []).join(', ')}
                  onChange={(e) =>
                    updateField(
                      'facilities',
                      e.target.value
                        .split(',')
                        .map((s) => s.trim().toLowerCase())
                        .filter(Boolean)
                    )
                  }
                  placeholder="wifi, parking, pool"
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Additional fees (comma-separated)</label>
                <input
                  className={inputCls}
                  value={(exp.additional_fees || []).join(', ')}
                  onChange={(e) =>
                    updateField(
                      'additional_fees',
                      e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean)
                    )
                  }
                  placeholder="Tourist tax, pet fee"
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Breakfast note</label>
                <input
                  className={inputCls}
                  value={exp.breakfast_note || ''}
                  onChange={(e) => updateField('breakfast_note', e.target.value || null)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Booking checks</label>
                <textarea
                  className={`${inputCls} min-h-[72px]`}
                  value={exp.booking_checks || ''}
                  onChange={(e) => updateField('booking_checks', e.target.value || null)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Accessibility</label>
                <textarea
                  className={`${inputCls} min-h-[72px]`}
                  value={exp.accessibility_note || ''}
                  onChange={(e) => updateField('accessibility_note', e.target.value || null)}
                />
              </div>
            </div>
          </section>
        ) : null}

        {/* 5. Licensed Media */}
        <section className={cardCls}>
          <div>
            <h2 className="text-base font-semibold text-[#17181A]">Licensed images &amp; credits</h2>
            <p className="text-xs text-[#8A857A]">
              Only add images with verified rights or open licences. Social media CDN thumbnails are blocked.
            </p>
            {exp.image_search_url ? (
              <p className="mt-2 text-sm text-[#5C574C]">
                Suggested search:{' '}
                <a
                  href={exp.image_search_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#2E9EE8] hover:underline"
                >
                  Open imagery search
                </a>
                {exp.image_alt_candidate ? (
                  <span className="block text-xs text-[#8A857A]">
                    Suggested alt: {exp.image_alt_candidate}
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>

          {mediaCandidates.filter((c) => c.media_status !== 'promoted' && c.media_status !== 'rejected').length >
          0 ? (
            <div className="rounded-xl border border-dashed border-[#E5E5E5] bg-[#FAF8F3] p-3">
              <p className="text-sm font-medium text-[#17181A]">Image candidates</p>
              <p className="mb-2 text-xs text-[#8A857A]">
                Promote one after you confirm the licence. Choose the licence in the form below first.
              </p>
              <ul className="space-y-2 text-sm">
                {mediaCandidates
                  .filter((c) => c.media_status !== 'promoted' && c.media_status !== 'rejected')
                  .map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1 truncate text-[#5C574C]">
                        {c.image_url || c.image_search_url || 'Candidate without URL yet'}
                        {c.image_alt_text ? (
                          <span className="block truncate text-xs text-[#8A857A]">{c.image_alt_text}</span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        disabled={!c.image_url}
                        onClick={() => promoteCandidate(c.id)}
                        className="shrink-0 rounded-full border border-[#2E9EE8] px-3 py-1 text-xs font-medium text-[#2E9EE8] hover:bg-[#2E9EE8]/10 disabled:opacity-50"
                      >
                        Promote
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}

          {media.length > 0 ? (
            <ul className="divide-y divide-[#E5E5E5] text-sm">
              {media.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="truncate">
                    <span className="font-medium text-[#17181A]">{m.license_type}</span>
                    {m.photographer_name ? ` · ${m.photographer_name}` : ''}
                    <p className="truncate text-xs text-[#8A857A]">{m.image_url}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeMedia(m.id)}
                    className="shrink-0 text-xs text-[#9C3226] hover:underline"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              className={inputCls}
              placeholder="Image URL (https://…)"
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
            />
            <select
              className={inputCls}
              value={mediaLicense}
              onChange={(e) => setMediaLicense(e.target.value as ExperienceMediaLicense)}
            >
              <option value="fibi_owned">FIBI owned</option>
              <option value="cc_by_sa">CC BY-SA</option>
              <option value="cc_by">CC BY</option>
              <option value="cc0">CC0</option>
              <option value="public_domain">Public domain</option>
              <option value="editorial_permission">Editorial permission</option>
              <option value="official_press">Official press image</option>
            </select>
            <input
              className={inputCls}
              placeholder="Photographer / creator"
              value={mediaPhotographer}
              onChange={(e) => setMediaPhotographer(e.target.value)}
            />
            <input
              className={inputCls}
              placeholder="Source name (e.g. Wikimedia Commons)"
              value={mediaSourceName}
              onChange={(e) => setMediaSourceName(e.target.value)}
            />
            <input
              className={inputCls}
              placeholder="Licence URL (optional)"
              value={mediaLicenseUrl}
              onChange={(e) => setMediaLicenseUrl(e.target.value)}
            />
            <button
              type="button"
              onClick={addMedia}
              disabled={!mediaUrl.trim()}
              className="rounded-lg border border-[#E5E5E5] bg-[#F5F2EC] px-3 py-2 text-xs font-medium text-[#17181A] hover:bg-[#EAE5DC] disabled:opacity-50"
            >
              Add licensed image
            </button>
          </div>
        </section>

        {/* 6. Partner / Affiliate Links */}
        <section className={cardCls}>
          <div>
            <h2 className="text-base font-semibold text-[#17181A]">Partner &amp; affiliate links</h2>
            <p className="text-xs text-[#8A857A]">
              Resolved server-side via /api/go/[id] with visible disclosure. Never alters Discover ranking.
            </p>
          </div>

          {affiliates.length > 0 ? (
            <ul className="divide-y divide-[#E5E5E5] text-sm">
              {affiliates.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="truncate">
                    <span className="font-medium text-[#17181A]">{a.partner_name}</span>
                    <p className="truncate text-xs text-[#8A857A]">{a.destination_url}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeAffiliate(a.id)}
                    className="shrink-0 text-xs text-[#9C3226] hover:underline"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              className={inputCls}
              placeholder="Partner name"
              value={affPartner}
              onChange={(e) => setAffPartner(e.target.value)}
            />
            <input
              className={inputCls}
              placeholder="Destination URL (https://…)"
              value={affDestUrl}
              onChange={(e) => setAffDestUrl(e.target.value)}
            />
            <input
              className={inputCls}
              placeholder="Server tracking params (e.g. ref=fibi)"
              value={affTracking}
              onChange={(e) => setAffTracking(e.target.value)}
            />
            <div className="flex gap-2">
              <input
                className={inputCls}
                placeholder="Custom disclosure note (optional)"
                value={affDisclosure}
                onChange={(e) => setAffDisclosure(e.target.value)}
              />
              <button
                type="button"
                onClick={addAffiliate}
                disabled={!affPartner.trim() || !affDestUrl.trim()}
                className="shrink-0 rounded-lg border border-[#E5E5E5] bg-[#F5F2EC] px-3 py-2 text-xs font-medium text-[#17181A] hover:bg-[#EAE5DC] disabled:opacity-50"
              >
                Add link
              </button>
            </div>
          </div>
        </section>
      </div>

      <AdminConfirmDialog
        open={confirmDelete}
        title={exp.status === 'published' ? 'Archive experience?' : 'Delete draft?'}
        body={
          exp.status === 'published'
            ? 'This removes the experience from public Discover while keeping existing saved places intact.'
            : 'This permanently deletes the unpublished draft.'
        }
        confirmLabel={exp.status === 'published' ? 'Archive' : 'Delete draft'}
        danger
        onConfirm={archiveOrDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  )
}
