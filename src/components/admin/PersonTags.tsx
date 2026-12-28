'use client'

import { useEffect, useState } from 'react'
import { ADMIN_CARD, AdminFetchError, adminFetch, BTN_SECONDARY, errorText, INPUT } from '@/components/admin/admin-ui'
import { SUGGESTED_TAGS } from '@/lib/admin-people-views'

type Tag = { id: string; tag: string }

export default function PersonTags({ endpoint, bare = false }: { endpoint: string; bare?: boolean }) {
  const [tags, setTags] = useState<Tag[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    let live = true
    adminFetch<{ tags: Tag[] }>(endpoint)
      .then((data) => live && setTags(data.tags ?? []))
      .catch((err) => {
        if (!live) return
        setUnavailable(err instanceof AdminFetchError && err.schemaMissing)
        setError(errorText(err))
      })
    return () => {
      live = false
    }
  }, [endpoint])

  const run = async (task: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await task()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const add = (value: string) =>
    run(async () => {
      const { tag } = await adminFetch<{ tag: Tag }>(endpoint, 'POST', { tag: value })
      setTags((prev) => (prev.some((t) => t.tag === tag.tag) ? prev : [tag, ...prev]))
      setDraft('')
    })

  const remove = (tag: Tag) =>
    run(async () => {
      await adminFetch(endpoint, 'DELETE', { id: tag.id })
      setTags((prev) => prev.filter((t) => t.tag !== tag.tag))
    })

  const unique = tags.filter((t, i) => tags.findIndex((x) => x.tag === t.tag) === i)
  const suggestions = SUGGESTED_TAGS.filter((t) => !unique.some((x) => x.tag === t))

  return (
    <section className={bare ? '' : ADMIN_CARD}>
      <h2 className={bare ? 'text-sm font-semibold text-[#17181A]' : 'text-base font-semibold text-[#17181A]'}>Tags</h2>
      {!unavailable && (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            {unique.length === 0 && !error && <p className="text-sm text-[#8A857A]">No tags yet.</p>}
            {unique.map((t) => (
              <span key={t.id} className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#E4F4FE] py-1 pl-3 pr-1.5 text-xs font-medium text-[#14639B]">
                <span className="truncate">{t.tag}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => remove(t)}
                  aria-label={`Remove tag ${t.tag}`}
                  className="h-5 w-5 shrink-0 rounded-full leading-none hover:bg-[#F1EEE6]"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <form
            className="mt-3 flex max-w-md gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (draft.trim()) void add(draft)
            }}
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={40}
              placeholder="Add a tag"
              aria-label="New tag"
              className={INPUT}
            />
            <button type="submit" disabled={busy || !draft.trim()} className={`${BTN_SECONDARY} shrink-0`}>
              Add
            </button>
          </form>
          {suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {suggestions.map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={busy}
                  onClick={() => add(t)}
                  className="rounded-full border border-dashed border-[#DAD5C9] px-2.5 py-0.5 text-xs text-[#5C574C] hover:bg-[#FAF8F3]"
                >
                  + {t}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {error && (
        <p className="mt-2 text-xs text-[#9C3226]" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
