'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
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

type ExperienceOption = { id: string; name: string; slug: string; status: string }

export default function ContentStudioPage() {
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [csvText, setCsvText] = useState('')
  const [csvFileName, setCsvFileName] = useState<string | null>(null)
  const [csvRowCount, setCsvRowCount] = useState<number | null>(null)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [experiences, setExperiences] = useState<ExperienceOption[]>([])
  const [selectedExpId, setSelectedExpId] = useState('')
  const [marketingChannel, setMarketingChannel] = useState('instagram')
  const [marketingPreview, setMarketingPreview] = useState<Record<string, unknown> | null>(null)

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
    void loadExperiences()
  }, [loadExperiences])

  const countCsvDataRows = (text: string) => {
    const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0)
    return Math.max(0, lines.length - 1)
  }

  const onCsvFileSelected = async (file: File | null) => {
    setImportResult(null)
    setError(null)
    setMessage(null)
    if (!file) {
      setCsvText('')
      setCsvFileName(null)
      setCsvRowCount(null)
      return
    }
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setError('Please choose a .csv file.')
      setCsvText('')
      setCsvFileName(null)
      setCsvRowCount(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }
    try {
      const text = await file.text()
      if (!text.trim()) {
        setError('That file looks empty.')
        setCsvText('')
        setCsvFileName(null)
        setCsvRowCount(null)
        return
      }
      setCsvText(text)
      setCsvFileName(file.name)
      setCsvRowCount(countCsvDataRows(text))
    } catch {
      setError("That didn't work. Try again.")
      setCsvText('')
      setCsvFileName(null)
      setCsvRowCount(null)
    }
  }

  const clearCsvFile = () => {
    setCsvText('')
    setCsvFileName(null)
    setCsvRowCount(null)
    setImportResult(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const runImport = async (
    dryRun: boolean,
    opts?: { useBundledCatalogue?: boolean; useBundledAccommodationCatalogue?: boolean }
  ) => {
    const useBundled = opts?.useBundledCatalogue === true
    const useBundledStay = opts?.useBundledAccommodationCatalogue === true
    if (!useBundled && !useBundledStay && !csvText.trim()) {
      setError('Choose a CSV file first.')
      return
    }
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
          ...(useBundledStay
            ? { useBundledAccommodationCatalogue: true }
            : useBundled
              ? { useBundledCatalogue: true }
              : { csvText }),
          dryRun,
          limit: null,
          geocode: !dryRun,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Import failed')
      setImportResult(data)
      setMessage(
        dryRun
          ? `Checked ${data.processed} of ${data.totalRowsInCsv} rows. Nothing was saved.`
          : `Imported ${data.inserted} drafts. Skipped ${data.skippedDuplicates} duplicates.`
      )
      if (!dryRun) void loadExperiences()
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
            Upload experiences, enrich drafts, curate collections, and create calm marketing packs —
            without publishing until you are ready.
          </p>
        </div>

        {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="text-sm text-[#9C3226]">{error}</p> : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <Link href="/app/admin/experiences" className="rounded-xl border border-[#E5E5E5] bg-[#FAF8F3] px-4 py-3 hover:border-[#2E9EE8]">
            Experiences
          </Link>
          <Link
            href="/app/admin/experiences?status=draft&category=places_to_stay"
            className="rounded-xl border border-[#E5E5E5] bg-[#FAF8F3] px-4 py-3 hover:border-[#2E9EE8]"
          >
            Places to stay drafts
          </Link>
          <Link href="/app/admin/collections" className="rounded-xl border border-[#E5E5E5] bg-[#FAF8F3] px-4 py-3 hover:border-[#2E9EE8]">
            Collections
          </Link>
          <Link href="/app/admin/guides" className="rounded-xl border border-[#E5E5E5] bg-[#FAF8F3] px-4 py-3 hover:border-[#2E9EE8]">
            Travel guides
          </Link>
          <Link href="/app/admin/moderation" className="rounded-xl border border-[#E5E5E5] bg-[#FAF8F3] px-4 py-3 hover:border-[#2E9EE8]">
            Moderation &amp; duplicates
          </Link>
          <Link href="/app/admin/emails/campaigns" className="rounded-xl border border-[#E5E5E5] bg-[#FAF8F3] px-4 py-3 hover:border-[#2E9EE8]">
            Email campaigns
          </Link>
        </div>

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">Upload experiences</h2>
          <p className="text-sm text-[#5C574C]">
            Choose a CSV of places, experiences, or places to stay. They import as drafts only —
            nothing goes live until you publish. Stay rates never use admission ticket fields.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void onCsvFileSelected(e.target.files?.[0] || null)}
              className="block w-full text-sm text-[#5C574C] file:mr-3 file:rounded-full file:border-0 file:bg-[#E4F4FE] file:px-4 file:py-2 file:text-sm file:font-medium file:text-[#14639B] hover:file:bg-[#d6ecfb]"
            />
            {csvFileName ? (
              <button type="button" disabled={busy} onClick={clearCsvFile} className={btnSecondary}>
                Clear
              </button>
            ) : null}
          </div>

          {csvFileName ? (
            <p className="text-sm text-[#5C574C]">
              {csvFileName}
              {csvRowCount != null ? ` · ${csvRowCount} row${csvRowCount === 1 ? '' : 's'}` : ''}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy || !csvText}
              className={btnSecondary}
              onClick={() => void runImport(true)}
            >
              Check first
            </button>
            <button
              type="button"
              disabled={busy || !csvText}
              className={btnPrimary}
              onClick={() => {
                if (
                  window.confirm(
                    'Import this CSV as drafts? Nothing will be published.'
                  )
                ) {
                  void runImport(false)
                }
              }}
            >
              Import as drafts
            </button>
          </div>

          {importResult ? (
            <div className="rounded-lg bg-[#F5F2EC] p-3 text-xs text-[#5C574C] space-y-1">
              <p>
                Processed {importResult.processed} / {importResult.totalRowsInCsv}
                {importResult.dryRun ? ' (check only)' : ` · inserted ${importResult.inserted}`}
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

          <details className="rounded-lg border border-[#E5E5E5] bg-[#FAF8F3] px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium text-[#5C574C]">
              One-time starter catalogues
            </summary>
            <p className="mt-2 text-sm text-[#5C574C]">
              Load bundled lists already in the project. Use once to get started — for new lists,
              upload a CSV above. Accommodation imports as Places to stay drafts (room rates, not
              tickets).
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy}
                className={btnSecondary}
                onClick={() => void runImport(true, { useBundledCatalogue: true })}
              >
                Check experiences catalogue
              </button>
              <button
                type="button"
                disabled={busy}
                className={btnSecondary}
                onClick={() => {
                  if (
                    window.confirm(
                      'Import the experiences catalogue as drafts? This will not publish.'
                    )
                  ) {
                    void runImport(false, { useBundledCatalogue: true })
                  }
                }}
              >
                Import experiences catalogue
              </button>
              <button
                type="button"
                disabled={busy}
                className={btnSecondary}
                onClick={() => void runImport(true, { useBundledAccommodationCatalogue: true })}
              >
                Check places to stay
              </button>
              <button
                type="button"
                disabled={busy}
                className={btnSecondary}
                onClick={() => {
                  if (
                    window.confirm(
                      'Import places to stay as drafts? Rates stay blank until verified. Nothing will publish.'
                    )
                  ) {
                    void runImport(false, { useBundledAccommodationCatalogue: true })
                  }
                }}
              >
                Import places to stay
              </button>
            </div>
          </details>
        </section>

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">AI enrichment &amp; imagery</h2>
          <p className="text-sm text-[#5C574C]">
            Select drafts on the experiences list to enrich empty fields, or open an experience to re-enrich
            and follow its imagery search link. Only attach images with verified commercial rights.
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <Link href="/app/admin/experiences?status=draft" className="text-[#2E9EE8] hover:underline">
              All drafts
            </Link>
            <Link
              href="/app/admin/experiences?status=draft&category=places_to_stay"
              className="text-[#2E9EE8] hover:underline"
            >
              Places to stay drafts
            </Link>
          </div>
        </section>

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">Collections</h2>
          <p className="text-sm text-[#5C574C]">
            Ready-made boards for For you. Seed from experiences, preview, then approve when they are ready.
          </p>
          <Link href="/app/admin/collections" className="inline-block text-sm text-[#2E9EE8] hover:underline">
            Open Collections
          </Link>
        </section>

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">Event occurrences</h2>
          <p className="text-sm text-[#5C574C]">
            Import dated runs on an experience editor (JSON bulk import). Dates must be verified with a
            source. Paid event feeds stay off until terms are reviewed.
          </p>
          <Link href="/app/admin/experiences?missing=dates" className="inline-block text-sm text-[#2E9EE8] hover:underline">
            Experiences missing dates
          </Link>
        </section>

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-[#17181A]">Publish readiness</h2>
          <p className="text-sm text-[#5C574C]">
            See which drafts still need facts before publish. Unknown prices are fine once marked checked.
          </p>
          <Link
            href="/app/admin/experiences?status=draft&missing=readiness"
            className="inline-block text-sm text-[#2E9EE8] hover:underline"
          >
            Drafts not ready to publish
          </Link>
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
