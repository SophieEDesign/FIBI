import Link from 'next/link'
import type { QuickChip } from '@/lib/discover/quick-filters'

const chipClass = (active: boolean) =>
  `inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-night-950 md:min-h-9 ${
    active
      ? 'border-sky-400 bg-sky-400 text-night-950'
      : 'border-night-600 bg-night-900/70 text-mist hover:border-sky-400/50'
  }`

export function FilterChip({ href, label, active = false }: { href: string; label: string; active?: boolean }) {
  return (
    <Link href={href} scroll={false} aria-current={active ? 'true' : undefined} className={chipClass(active)}>
      {active ? <span className="mr-1.5" aria-hidden>✓</span> : null}
      {label}
    </Link>
  )
}

export function FilterToggle({
  label,
  active = false,
  onClick,
}: {
  label: string
  active?: boolean
  onClick: () => void
}) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={chipClass(active)}>
      {active ? <span className="mr-1.5" aria-hidden>✓</span> : null}
      {label}
    </button>
  )
}

export default function DiscoverFilterChips({
  label,
  chips,
  lead,
  layout = 'scroll',
}: {
  label: string
  chips: QuickChip[]
  lead?: string
  /** `scroll` keeps the original full-width row. `wrap` is for panels and drawers. */
  layout?: 'scroll' | 'wrap'
}) {
  if (chips.length === 0) return null
  const layoutClass =
    layout === 'wrap'
      ? 'flex flex-wrap items-center gap-2'
      : '-mx-5 sm:-mx-8 flex items-center gap-2 overflow-x-auto px-5 sm:px-8 pb-1 [scrollbar-width:none]'
  return (
    <nav aria-label={label} className={layoutClass}>
      {lead ? <span className="shrink-0 pr-1 text-xs font-medium text-mist-faint">{lead}</span> : null}
      {chips.map((chip) => (
        <FilterChip key={chip.key} href={chip.href} label={chip.label} active={chip.active} />
      ))}
    </nav>
  )
}
