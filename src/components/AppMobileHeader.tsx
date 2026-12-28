'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import ThemeToggle from '@/components/ThemeToggle'

/** Shared mobile header. Guides sits here; Saved, Map, Plans and Profile live in the tab bar. */
export default function AppMobileHeader() {
  const pathname = usePathname()
  const guidesActive = pathname?.startsWith('/app/guides') ?? false

  return (
    <header className="md:hidden sticky top-0 z-20 border-b border-[color:var(--border-subtle)] bg-[color:var(--surface-glass)] backdrop-blur-[18px] backdrop-saturate-150">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <Link href="/app" className="flex items-center gap-2 w-fit">
          <img src="/FIBI Logo.png" alt="FIBI" className="h-7 w-auto" />
          <span className="text-lg font-semibold text-charcoal tracking-tight">FIBI</span>
        </Link>
        <div className="flex items-center gap-1">
          <Link
            href="/app/guides"
            aria-current={guidesActive ? 'page' : undefined}
            className={`inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium transition-colors duration-fast ease-standard ${
              guidesActive
                ? 'bg-accent text-white'
                : 'text-secondary hover:bg-[color:var(--bg-inset)] hover:text-[color:var(--text-primary)]'
            }`}
          >
            Guides
          </Link>
          <ThemeToggle variant="icon" />
        </div>
      </div>
    </header>
  )
}
