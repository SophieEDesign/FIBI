'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'

type ImportResult = {
  dryRun?: boolean
  totalRowsInCsv?: number
  processed?: number
  inserted?: number
  skippedDuplicates?: number
  matchCandidates?: number
  errors?: Array<{ slug?: string; error: string }>
  preview?: Array<Record<string, unknown>>
}

type CollectionDef = { slug: string; name: string; description: string }
type CollectionRow = {
  id: string
  name: string
  public_slug: string | null
  directory_status: string
  published_at: string | null
}

type ExperienceOption = { id: string; name: string; slug: string; status: string }

export default function ContentStudioPage() {
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [importLimit, setImportLimit] = useState(5)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)

  const [defs, setDefs] = useState<CollectionDef[]>([])
  const [collections, setCollections] = useState<CollectionRow[]>([])

  const [experiences, setExperiences] = useState<ExperienceOption[]>([])
  const [selectedExpId, setSelectedExpId] = useState('')
  const [marketingChannel, setMarketingChannel] = useState('instagram')
  const [marketingPreview, setMarketingPreview] = useState<Record<string, unknown> | null>(null)

  const loadCollections = useCallback(async () => {
    const headers = await getAdminAuthHeaders()
    const res = await fetch('/api/admin/collections', { credentials: 'include', headers })
    if (!res.ok) return
    const data = await res.json()
    setDefs(data.definitions || [])
    setCollections(data.collections || [])
  }, [])

  const loadExperiences = useCallback(async () => {
    const headers = await getAdminAuthHeaders()
    const res = await fetch('/api/admin/experiences?origin_source=catalogue_import&status=draft', {
      credentials: 'include',
      headers,
    })
    if (!res.ok) {
      const all = await fetch('/api/admin/experiences?status=draft', {
        credentials: 'include',
        headers,
      })
      if (!all.ok) return
      const data = await all.json()
      setExperiences(
        (data.experiences || []).slice(0, 80).map((e: ExperienceOption) => ({
          id: e.id,
          name: e.name,
          slug: e.slug,
          status: e.status,
        }))
      )
      return
    }
    const data = await res.json()
    const list = (data.experiences || []).slice(0, 80)
    setExperiences(
      list.map((e: ExperienceOption) => ({
        id: e.id,
        name: e.name,
        slug: e.slug,
        status: e.status,
      }))
    )
    if (list[0] && !selectedExpId) setSelectedExpId(list[0].id)
  }, [selectedExpId])

  useEffect(() => {
    void loadCollections()
    void loadExperiences()
  }, [loadCollections, loadExperiences])

  const runImport = async (dryRun: boolean, limit: number | null) => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/experiences/import', {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          useBundledCatalogue: true,
          dryRun,
          limit,
          geocode: !dryRun,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Import failed')
      setImportResult(data)
      setMessage(
        dryRun
          ? `Dry run: ${data.processed} of ${data.totalRowsInCsv} rows checked.`
          : `Imported ${data.inserted} drafts. Skipped ${data.skippedDuplicates} duplicates.`
      )
      if (!dryRun) void loadExperiences()
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setBusy(false)
    }
  }

  const seedCollections = async () => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/collections', {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ seedAll: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Seeding failed')
      const ok = (data.results || []).filter((r: { status: string }) => r.status === 'ok').length
      setMessage(`Seeded ${ok} collections as unlisted. Approve them after experiences are verified.`)
      await loadCollections()
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setBusy(false)
    }
  }

  const generateMarketing = async () => {
    if (!selectedExpId) return
    setBusy(true)
    setError(null)
    setMessage(null)
    setMarketingPreview(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/content/generate', {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ experienceId: selectedExpId, channel: marketingChannel }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Generation failed')
      setMarketingPreview(data.body || data)
      setMessage(`Created ${marketingChannel} draft for this experience.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setBusy(false)
    }
  }

  const cardCls = 'rounded-[14px] border border-[#E5E5E5] bg-white p-5 space-y-3'
  const btnPrimary =
    'rounded-full bg-[#2E9EE8] px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60'
  const btnSecondary =
    'rounded-full border border-[#2E9EE8] px-4 py-2 text-sm font-medium text-[#2E9EE8] hover:bg-[#2E9EE8]/10 disabled:opacity-60'

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#17181A]">Content Studio</h1>
          <p className="mt-1 text-sm text-[#5C574C]">
            Import the catalogue, enrich drafts, curate collections, and create calm marketing packs —
            without publishing until you are ready.
          </p>
        </div>

        {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="text-sm text-[#9C3226]">{error}</p> : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <Link href="/app/admin/experiences" className="rounded-xl border border-[#E5E5E5] bg-[#FAF8F3] px-4 py-3 hover:border-[#2E9EE8]">
            Experiences
          </Link>
          <Link href="/app/admin/moderation" className="rounded-xl border border-[#E5E5E5] bg-[#FAF8F3] px-4 py-3 hover:border-[#2E9EE8]">
            Moderation &amp; duplicates
          </Link>
          <Link href="/app/admin/guides" className="rounded-xl border border-[#E5E5E5] bg-[#FAF8F3] px-4 py-3 hover:border-[#2E9EE8]">
            Travel guides
          </Link>
          <Link href="/app/admin/emails/campaigns" className="rounded-xl border border-[#E5E5E5] bg-[#FAF8F3] px-4 py-3 hover:border-[#2E9EE8]">
            Email campaigns
          </Link>
        </div>

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">Bulk CSV import</h2>
          <p className="text-sm text-[#5C574C]">
            Uses the bundled FIBI experience catalogue. Imports as drafts only. Blank prices stay unknown.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm text-[#5C574C]">
              Batch size{' '}
              <input
                type="number"
                min={1}
                max={200}
                value={importLimit}
                onChange={(e) => setImportLimit(Number(e.target.value) || 5)}
                className="ml-1 h-9 w-20 rounded-lg border border-[#E5E5E5] px-2 text-sm"
              />
            </label>
            <button type="button" disabled={busy} className={btnSecondary} onClick={() => runImport(true, importLimit)}>
              Dry run (first {importLimit})
            </button>
            <button type="button" disabled={busy} className={btnPrimary} onClick={() => runImport(false, importLimit)}>
              Import first {importLimit}
            </button>
            <button type="button" disabled={busy} className={btnSecondary} onClick={() => runImport(true, null)}>
              Dry run all 118
            </button>
            <button
              type="button"
              disabled={busy}
              className={btnSecondary}
              onClick={() => {
                if (window.confirm('Import the full catalogue as drafts? This will not publish.')) {
                  void runImport(false, null)
                }
              }}
            >
              Import full catalogue
            </button>
          </div>
          {importResult ? (
            <div className="rounded-lg bg-[#F5F2EC] p-3 text-xs text-[#5C574C] space-y-1">
              <p>
                Processed {importResult.processed} / {importResult.totalRowsInCsv}
                {importResult.dryRun ? ' (dry run)' : ` · inserted ${importResult.inserted}`}
                {importResult.skippedDuplicates ? ` · skipped ${importResult.skippedDuplicates}` : ''}
                {importResult.matchCandidates ? ` · match queue ${importResult.matchCandidates}` : ''}
              </p>
              {importResult.errors && importResult.errors.length > 0 ? (
                <p className="text-[#9C3226]">{importResult.errors.length} errors — check server logs.</p>
              ) : null}
              <ul className="max-h-40 overflow-auto space-y-0.5">
                {(importResult.preview || []).slice(0, 12).map((row, i) => (
                  <li key={i}>
                    {String(row.action)} · {String(row.slug || row.name || '')}
                    {row.hasOccurrence ? ' · occurrence' : ''}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">AI enrichment &amp; imagery</h2>
          <p className="text-sm text-[#5C574C]">
            Select drafts on the experiences list to enrich empty fields, or open an experience to re-enrich
            and follow its imagery search link. Only attach images with verified commercial rights.
          </p>
          <Link href="/app/admin/experiences?status=draft" className="inline-block text-sm text-[#2E9EE8] hover:underline">
            Open drafts with filters
          </Link>
        </section>

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">Editorial collections</h2>
          <p className="text-sm text-[#5C574C]">
            Seed eight unlisted boards from catalogue rules. They stay off /collections until you approve them.
          </p>
          <button type="button" disabled={busy} className={btnPrimary} onClick={seedCollections}>
            Seed all eight collections
          </button>
          <ul className="divide-y divide-[#E5E5E5] text-sm">
            {defs.map((d) => {
              const existing = collections.find((c) => c.public_slug === d.slug)
              return (
                <li key={d.slug} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:justify-between">
                  <div>
                    <p className="font-medium text-[#17181A]">{d.name}</p>
                    <p className="text-xs text-[#8A857A]">{d.description}</p>
                  </div>
                  <p className="shrink-0 text-xs text-[#5C574C]">
                    {existing
                      ? `${existing.directory_status}${existing.id ? ` · ${existing.id.slice(0, 8)}` : ''}`
                      : 'Not created yet'}
                  </p>
                </li>
              )
            })}
          </ul>
        </section>

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">Marketing content</h2>
          <p className="text-sm text-[#5C574C]">
            Create a draft email campaign, SEO travel guide, or Instagram / Pinterest copy pack from one
            experience. Social packs are copy only — nothing is posted.
          </p>
          <div className="flex flex-wrap gap-3">
            <select
              value={selectedExpId}
              onChange={(e) => setSelectedExpId(e.target.value)}
              className="h-10 min-w-[200px] rounded-lg border border-[#E5E5E5] px-3 text-sm"
            >
              <option value="">Choose experience…</option>
              {experiences.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <select
              value={marketingChannel}
              onChange={(e) => setMarketingChannel(e.target.value)}
              className="h-10 rounded-lg border border-[#E5E5E5] px-3 text-sm"
            >
              <option value="instagram">Instagram</option>
              <option value="pinterest">Pinterest</option>
              <option value="email">Email draft</option>
              <option value="seo_guide">SEO guide draft</option>
            </select>
            <button type="button" disabled={busy || !selectedExpId} className={btnPrimary} onClick={generateMarketing}>
              Generate
            </button>
          </div>
          {marketingPreview ? (
            <pre className="max-h-64 overflow-auto rounded-lg bg-[#F5F2EC] p-3 text-xs text-[#5C574C] whitespace-pre-wrap">
              {JSON.stringify(marketingPreview, null, 2)}
            </pre>
          ) : null}
        </section>

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">Update prices &amp; events</h2>
          <p className="text-sm text-[#5C574C]">
            Filter experiences by unknown or stale prices, verify from the editor, and add sourced
            occurrence dates only — never invent festival years.
          </p>
          <div className="flex flex-wrap gap-3 text-sm">
            <Link href="/app/admin/experiences" className="text-[#2E9EE8] hover:underline">
              Price verification
            </Link>
            <Link href="/app/admin/experiences" className="text-[#2E9EE8] hover:underline">
              Import events via editor occurrences
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
