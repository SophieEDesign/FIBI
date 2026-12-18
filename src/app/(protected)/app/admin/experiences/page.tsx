'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'
import { CATEGORY_LABELS, CATEGORY_ORDER, isExperienceCategory } from '@/lib/discover/types'
import { formatGbp } from '@/lib/costing/currency'
import { readinessLabel, type ContentReadiness } from '@/lib/experiences/content-readiness'
import type { Experience } from '@/types/database'

type ExperienceRow = Experience & { readiness?: ContentReadiness }

export default function AdminExperiencesPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [experiences, setExperiences] = useState<ExperienceRow[]>([])
  const [readinessSummary, setReadinessSummary] = useState<{ ready: number; needs_work: number } | null>(
    null
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [fromUrl, setFromUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const [importNote, setImportNote] = useState<string | null>(null)

  const urlCategory = searchParams.get('category') || ''
  const urlStatus = searchParams.get('status') || ''
  const [statusFilter, setStatusFilter] = useState<string>(urlStatus)
  const [categoryFilter, setCategoryFilter] = useState<string>(
    urlCategory && isExperienceCategory(urlCategory) ? urlCategory : ''
  )
  const [staleOnly, setStaleOnly] = useState<boolean>(searchParams.get('stale_price') === 'true')
  const [originFilter, setOriginFilter] = useState<string>(searchParams.get('origin_source') || '')
  const [priceStatusFilter, setPriceStatusFilter] = useState<string>(
    searchParams.get('price_status') || ''
  )
  const [missingFilter, setMissingFilter] = useState<string>(searchParams.get('missing') || '')
  const [search, setSearch] = useState<string>(searchParams.get('q') || '')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [enriching, setEnriching] = useState(false)
  const selectAllRef = useRef<HTMLInputElement>(null)

  // Keep filters in sync when Content Studio (or another deep link) changes the URL.
  useEffect(() => {
    setStatusFilter(urlStatus)
    setCategoryFilter(urlCategory && isExperienceCategory(urlCategory) ? urlCategory : '')
    setStaleOnly(searchParams.get('stale_price') === 'true')
    setOriginFilter(searchParams.get('origin_source') || '')
    setPriceStatusFilter(searchParams.get('price_status') || '')
    setMissingFilter(searchParams.get('missing') || '')
    setSearch(searchParams.get('q') || '')
  }, [urlStatus, urlCategory, searchParams])

  const loadExperiences = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const qs = new URLSearchParams()
      if (statusFilter) qs.set('status', statusFilter)
      if (categoryFilter) qs.set('category', categoryFilter)
      if (staleOnly) qs.set('stale_price', 'true')
      if (originFilter) qs.set('origin_source', originFilter)
      if (priceStatusFilter) qs.set('price_status', priceStatusFilter)
      if (missingFilter) qs.set('missing', missingFilter)
      if (search.trim()) qs.set('q', search.trim())
      const res = await fetch(`/api/admin/experiences${qs.toString() ? `?${qs.toString()}` : ''}`, {
        credentials: 'include',
        headers,
      })
      if (!res.ok) throw new Error('Failed to load experiences')
      const data = await res.json()
      setExperiences(data.experiences || [])
      setReadinessSummary(data.readiness_summary ?? null)
      setSelected(new Set())
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setLoading(false)
    }
  }, [statusFilter, categoryFilter, staleOnly, originFilter, priceStatusFilter, missingFilter, search])

  useEffect(() => {
    void loadExperiences()
  }, [loadExperiences])

  const createExperience = async () => {
    setCreating(true)
    setError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/experiences', {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Untitled experience', category: 'day_out', experience_type: 'place' }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to create')
      router.push(`/app/admin/experiences/${data.experience.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
      setCreating(false)
    }
  }

  const importFromUrl = async () => {
    if (!fromUrl.trim()) return
    setImporting(true)
    setError(null)
    setImportNote(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/experiences/from-url', {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: fromUrl.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to import')
      const dupCount = Array.isArray(data.potentialDuplicates) ? data.potentialDuplicates.length : 0
      if (dupCount > 0) {
        setImportNote(`Draft ready. ${dupCount} possible duplicate${dupCount === 1 ? '' : 's'} to review.`)
      }
      router.push(`/app/admin/experiences/${data.experience.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
      setImporting(false)
    }
  }

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const allSelected = experiences.length > 0 && selected.size === experiences.length
  const someSelected = selected.size > 0 && !allSelected

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected
    }
  }, [someSelected])

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelected(new Set())
      return
    }
    setSelected(new Set(experiences.map((exp) => exp.id)))
  }

  const bulkEnrich = async () => {
    if (selected.size === 0) return
    setEnriching(true)
    setError(null)
    setImportNote(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/experiences/bulk-enrich', {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(selected), applyEmptyOnly: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Enrichment failed')
      const updated = (data.results || []).filter((r: { status: string }) => r.status === 'updated').length
      setImportNote(`Enriched ${updated} of ${selected.size}. Empty fields only — check each draft.`)
      await loadExperiences()
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setEnriching(false)
    }
  }

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-[#17181A]">Experiences</h1>
            <p className="mt-1 text-sm text-[#5C574C]">
              Shared public directory of places, venues, stays and events. Separate from private saves.
            </p>
            <p className="mt-1 text-sm">
              <Link href="/app/admin/content" className="text-[#2E9EE8] hover:underline">
                Open Content Studio
              </Link>
            </p>
          </div>
          <button
            type="button"
            onClick={createExperience}
            disabled={creating}
            className="rounded-full bg-[#2E9EE8] px-4 py-2 text-sm font-medium text-white transition-opacity duration-[130ms] hover:opacity-90 disabled:opacity-60"
          >
            {creating ? 'Creating…' : 'New experience'}
          </button>
        </div>

        <div className="mb-6 rounded-[14px] border border-[#E5E5E5] bg-white p-4">
          <label htmlFor="from-url" className="block text-sm font-medium text-[#17181A]">
            Paste an official URL
          </label>
          <p className="mt-1 text-sm text-[#5C574C]">
            We suggest a title, place and details for you to check. Nothing is published until you say so.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              id="from-url"
              type="url"
              value={fromUrl}
              onChange={(e) => setFromUrl(e.target.value)}
              placeholder="https://…"
              className="h-10 min-w-0 flex-1 rounded-lg border border-[#E5E5E5] px-3 text-sm text-[#17181A] focus:border-[#2E9EE8] focus:outline-none"
            />
            <button
              type="button"
              onClick={importFromUrl}
              disabled={importing || !fromUrl.trim()}
              className="h-10 shrink-0 rounded-full border border-[#2E9EE8] px-4 text-sm font-medium text-[#2E9EE8] hover:bg-[#2E9EE8]/10 disabled:opacity-60"
            >
              {importing ? 'Preparing draft…' : 'Create draft from URL'}
            </button>
          </div>
          {importNote ? <p className="mt-2 text-sm text-[#5C574C]">{importNote}</p> : null}
        </div>

        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-[14px] border border-[#E5E5E5] bg-white p-3.5">
          <input
            type="search"
            placeholder="Search name, slug or place…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 rounded-lg border border-[#E5E5E5] px-3 text-sm text-[#17181A] focus:border-[#2E9EE8] focus:outline-none"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#17181A]"
          >
            <option value="">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="pending_review">Pending review</option>
            <option value="archived">Archived</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#17181A]"
          >
            <option value="">All categories</option>
            {CATEGORY_ORDER.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
          <select
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#17181A]"
          >
            <option value="">All origins</option>
            <option value="catalogue_import">Catalogue import</option>
            <option value="catalogue_seed">Catalogue seed</option>
            <option value="editorial">Editorial</option>
            <option value="community">Community</option>
          </select>
          <select
            value={priceStatusFilter}
            onChange={(e) => setPriceStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#17181A]"
          >
            <option value="">All price statuses</option>
            <option value="unknown">Unknown</option>
            <option value="estimated">Estimated</option>
            <option value="exact">Exact</option>
            <option value="free">Free</option>
          </select>
          <select
            value={missingFilter}
            onChange={(e) => setMissingFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#17181A]"
          >
            <option value="">Missing…</option>
            <option value="image">Missing image</option>
            <option value="price">Missing price</option>
            <option value="dates">Missing dates</option>
            <option value="coords">Missing coordinates</option>
            <option value="booking">Missing booking/URL</option>
            <option value="readiness">Not ready to publish</option>
          </select>
          <label className="inline-flex items-center gap-2 text-xs text-[#5C574C]">
            <input
              type="checkbox"
              checked={staleOnly}
              onChange={(e) => setStaleOnly(e.target.checked)}
              className="rounded border-[#E5E5E5]"
            />
            Needs price check (90d+)
          </label>
          <button
            type="button"
            onClick={bulkEnrich}
            disabled={enriching || selected.size === 0}
            className="h-9 rounded-full border border-[#2E9EE8] px-3 text-sm font-medium text-[#2E9EE8] hover:bg-[#2E9EE8]/10 disabled:opacity-60"
          >
            {enriching ? 'Enriching…' : `Enrich selected (${selected.size})`}
          </button>
        </div>

        {error && <p className="mb-4 text-sm text-[#9C3226]">{error}</p>}

        {readinessSummary ? (
          <p className="mb-4 text-sm text-[#5C574C]">
            Ready to publish: {readinessSummary.ready} · Needs work: {readinessSummary.needs_work}
          </p>
        ) : null}

        {loading ? (
          <p className="text-[#8A857A]">Loading…</p>
        ) : experiences.length === 0 ? (
          <p className="text-[#5C574C]">No experiences match those filters yet.</p>
        ) : (
          <div className="overflow-hidden rounded-[14px] border border-[#E5E5E5] bg-white shadow-[0_1px_2px_rgba(26,26,24,0.06),0_8px_24px_rgba(46,70,120,0.08)]">
            <table className="min-w-full divide-y divide-[#E5E5E5] text-sm">
              <thead className="bg-[#F5F2EC]">
                <tr>
                  <th className="px-3 py-3 text-left font-medium text-[#8A857A]">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all experiences"
                    />
                  </th>
                  <th className="px-4 py-3 text-left font-medium text-[#8A857A]">Experience</th>
                  <th className="px-4 py-3 text-left font-medium text-[#8A857A]">Category &amp; type</th>
                  <th className="px-4 py-3 text-left font-medium text-[#8A857A]">Status</th>
                  <th className="px-4 py-3 text-left font-medium text-[#8A857A]">Readiness</th>
                  <th className="px-4 py-3 text-left font-medium text-[#8A857A]">Adult ticket</th>
                  <th className="px-4 py-3 text-left font-medium text-[#8A857A]">Price checked</th>
                  <th className="px-4 py-3 text-left font-medium text-[#8A857A]">Where</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {experiences.map((exp) => (
                  <tr key={exp.id} className="hover:bg-[#FAF8F3]">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selected.has(exp.id)}
                        onChange={() => toggleSelected(exp.id)}
                        aria-label={`Select ${exp.name}`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/app/admin/experiences/${exp.id}`}
                        className="font-medium text-[#17181A] hover:underline"
                      >
                        {exp.name}
                      </Link>
                      {exp.featured && (
                        <span className="ml-2 rounded-full bg-[#FEF6DF] px-2 py-0.5 text-xs text-[#8C6500]">
                          Featured
                        </span>
                      )}
                      {exp.has_affiliate_link && (
                        <span className="ml-1.5 rounded-full bg-[#E4F4FE] px-2 py-0.5 text-xs text-[#14639B]">
                          Partner
                        </span>
                      )}
                      <p className="text-xs text-[#8A857A]">/{exp.slug}</p>
                    </td>
                    <td className="px-4 py-3 text-[#5C574C]">
                      {CATEGORY_LABELS[exp.category] ?? exp.category}
                      <span className="ml-1 text-xs text-[#8A857A]">({exp.experience_type})</span>
                    </td>
                    <td className="px-4 py-3 capitalize text-[#5C574C]">
                      {exp.status.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3 text-[#5C574C]">
                      {exp.readiness ? (
                        <span
                          className={
                            exp.readiness.ready ? 'text-emerald-700' : 'text-[#8C6500]'
                          }
                        >
                          {readinessLabel(exp.readiness)} ({exp.readiness.score}%)
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#5C574C]">
                      {exp.adult_ticket_pence == null
                        ? 'Unknown'
                        : exp.adult_ticket_pence === 0
                          ? 'Free'
                          : formatGbp(exp.adult_ticket_pence)}
                    </td>
                    <td className="px-4 py-3 text-[#8A857A]">
                      {exp.price_verified_at
                        ? new Date(exp.price_verified_at).toLocaleDateString('en-GB')
                        : 'Not yet'}
                    </td>
                    <td className="px-4 py-3 text-[#5C574C]">
                      {exp.where_label || exp.city || exp.country || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
