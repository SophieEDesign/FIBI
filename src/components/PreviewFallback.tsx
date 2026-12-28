import { isExperienceCategory } from '@/lib/discover/types'
import { parseCategories } from '@/lib/category-labels'
import { coverForExperience } from '@/lib/discover/editorial-images'
import { savedFromLabel } from '@/lib/utils'

type PreviewFallbackProps = {
  url?: string | null
  /** Place name shown under the mark. Falls back to where the link came from. */
  label?: string | null
  category?: string | null
  /** Icon only, for small thumbnails. */
  compact?: boolean
  className?: string
}

/** Branded stand-in when a saved place has no preview image. */
export default function PreviewFallback({ url, label, category, compact = false, className = '' }: PreviewFallbackProps) {
  const [kind] = parseCategories(category)
  const image =
    !compact && kind && isExperienceCategory(kind) ? coverForExperience({ id: '', category: kind, title: '' }).src : null
  const text = label?.trim() || savedFromLabel(url)

  return (
    <div
      role={compact ? 'img' : undefined}
      aria-label={compact ? text : undefined}
      className={`absolute inset-0 flex flex-col items-center justify-center gap-2.5 overflow-hidden bg-[color:var(--bg-inset,#f3f2f8)] bg-[linear-gradient(135deg,rgba(88,184,248,0.38)_0%,rgba(200,136,216,0.34)_55%,rgba(232,184,8,0.28)_100%)] p-3 text-center text-[color:var(--text-primary)] ${className}`}
    >
      {image ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" aria-hidden loading="lazy" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-md" />
          <div className="absolute inset-0 bg-white/35" aria-hidden />
        </>
      ) : null}
      <span
        aria-hidden
        className={`relative inline-flex shrink-0 items-center justify-center rounded-full bg-indigo-950/90 shadow-soft ${compact ? 'h-9 w-9' : 'h-12 w-12'}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/fibi-mark.png" alt="" className={compact ? 'h-5 w-auto' : 'h-7 w-auto'} />
      </span>
      {compact ? null : (
        <p className="relative line-clamp-2 max-w-[16rem] text-xs font-medium leading-snug sm:text-sm">{text}</p>
      )}
    </div>
  )
}
