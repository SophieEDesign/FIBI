'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

const TABS: { href: string; label: string; match?: (path: string) => boolean }[] = [
  {
    href: '/app/admin/emails/contacts',
    label: 'Contacts',
    match: (p) => p.startsWith('/app/admin/emails/contacts') || p.startsWith('/app/admin/emails/audiences'),
  },
  {
    href: '/app/admin/emails/segments',
    label: 'Segments',
    match: (p) => p.startsWith('/app/admin/emails/segments'),
  },
  {
    href: '/app/admin/emails/campaigns',
    label: 'Campaigns',
    match: (p) => p.startsWith('/app/admin/emails/campaigns'),
  },
  {
    href: '/app/admin/emails/templates',
    label: 'Templates',
    match: (p) => p.startsWith('/app/admin/emails/templates'),
  },
  {
    href: '/app/admin/emails/automations',
    label: 'Automations',
    match: (p) => p.startsWith('/app/admin/emails/automations'),
  },
  {
    href: '/app/admin/emails/activity',
    label: 'Activity',
    match: (p) =>
      p.startsWith('/app/admin/emails/activity') || p.startsWith('/app/admin/emails/log'),
  },
]

export interface EmailMarketingShellProps {
  title: string
  subtitle?: string
  primaryAction?: ReactNode
  children: ReactNode
}

/**
 * HubSpot-style chrome for Marketing Email: horizontal subnav + page header.
 */
export default function EmailMarketingShell({
  title,
  subtitle,
  primaryAction,
  children,
}: EmailMarketingShellProps) {
  const pathname = usePathname() || ''

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 border-b border-[color:var(--border-subtle)]">
          <nav className="-mb-px flex flex-wrap gap-1" aria-label="Marketing email">
            {TABS.map((tab) => {
              const active = tab.match ? tab.match(pathname) : pathname.startsWith(tab.href)
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`rounded-t-lg px-3 py-2.5 text-sm transition-colors ${
                    active
                      ? 'border-b-2 border-[color:var(--accent)] font-medium text-[color:var(--text-primary)]'
                      : 'border-b-2 border-transparent text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--text-primary)]">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-1 text-sm text-[color:var(--text-secondary)]">{subtitle}</p>
            ) : null}
          </div>
          {primaryAction ? <div className="shrink-0">{primaryAction}</div> : null}
        </div>

        {children}
      </div>
    </div>
  )
}
