import Link from 'next/link'
import type { QuickChip } from '@/lib/discover/quick-filters'

export function FilterChip({ href, label, active = false }: { href: string; label: string; active?: boolean }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? 'true' : undefined}
      className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-medium transition-colors ${
        active
          ? 'border-sky-400 bg-sky-400 text-night-950'
          : 'border-night-600 bg-night-900/70 text-mist hover:border-sky-400/50'
      }`}
    >
      {label}
    </Link>
  )
}

export default function DiscoverFilterChips({
  label,
  chips,
  lead,
}: {
  label: string
  chips: QuickChip[]
  lead?: string
}) {
  if (chips.length === 0) return null
  return (
    <nav
      aria-label={label}
      className="-mx-5 sm:-mx-8 flex items-center gap-2 overflow-x-auto px-5 sm:px-8 pb-1 [scrollbar-width:none]"
    >
      {lead ? <span className="shrink-0 pr-1 text-xs font-medium text-mist-faint">{lead}</span> : null}
      {chips.map((chip) => (
        <FilterChip key={chip.key} href={chip.href} label={chip.label} active={chip.active} />
      ))}
    </nav>
  )
}
