'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

const NAV = [
  { href: '/app/admin', label: 'Today', exact: true },
  {
    label: 'People',
    items: [
      { href: '/app/admin/people', label: 'All people' },
      { href: '/app/admin/people/creators', label: 'Creators & beta' },
      { href: '/app/admin/signup-attempts', label: 'Signup attempts' },
    ],
  },
  {
    label: 'Email',
    items: [
      { href: '/app/admin/emails/contacts', label: 'Contacts' },
      { href: '/app/admin/emails/segments', label: 'Segments' },
      { href: '/app/admin/emails/campaigns', label: 'Emails' },
      { href: '/app/admin/emails/templates', label: 'Templates' },
      { href: '/app/admin/emails/automations', label: 'Automations' },
      { href: '/app/admin/emails/activity', label: 'Activity' },
    ],
  },
  {
    label: 'Reach',
    items: [{ href: '/app/admin/push', label: 'Push notifications' }],
  },
  {
    label: 'Content',
    items: [
      { href: '/app/admin/content', label: 'Content Studio' },
      { href: '/app/admin/experiences', label: 'Experiences' },
      { href: '/app/admin/collections', label: 'Collections' },
      { href: '/app/admin/moderation', label: 'Moderation' },
      { href: '/app/admin/guides', label: 'Travel guides' },
    ],
  },
] as const

function linkActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href
  if (href === '/app/admin/people') {
    return pathname === href || (pathname.startsWith('/app/admin/people/') && !pathname.startsWith('/app/admin/people/creators'))
  }
  if (href === '/app/admin/guides') {
    return pathname === href || pathname.startsWith('/app/admin/guides/')
  }
  if (href === '/app/admin/experiences') {
    return pathname === href || pathname.startsWith('/app/admin/experiences/')
  }
  if (href === '/app/admin/collections') {
    return pathname === href || pathname.startsWith('/app/admin/collections/')
  }
  if (href === '/app/admin/content') {
    return pathname === href || pathname.startsWith('/app/admin/content/')
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}

export default function AdminSidebar({ adminEmail }: { adminEmail?: string | null }) {
  const pathname = usePathname() || '/app/admin'
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  const linkCls = (active: boolean) =>
    `rounded-full px-3 py-2 text-sm transition-colors duration-[130ms] ${
      active
        ? 'bg-[color:var(--accent-soft)] font-medium text-[color:var(--text-brand)]'
        : 'text-[color:var(--text-secondary)] hover:bg-[color:var(--bg-inset)] hover:text-[color:var(--text-primary)]'
    }`

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-[color:var(--border-subtle)] bg-[color:var(--bg-surface)] md:w-56 md:border-b-0 md:border-r">
      <div className="flex items-center justify-between px-4 py-3 md:border-b md:border-[color:var(--border-subtle)] md:py-5">
        <Link
          href="/app/admin"
          className="text-lg font-semibold tracking-tight text-[color:var(--text-primary)]"
        >
          FIBI admin
        </Link>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="admin-menu"
          className="rounded-full border border-[color:var(--border-subtle)] px-3 py-1.5 text-sm font-medium text-[color:var(--text-primary)] md:hidden"
        >
          {open ? 'Close' : 'Menu'}
        </button>
      </div>
      <div
        id="admin-menu"
        className={`${open ? 'flex' : 'hidden'} flex-1 flex-col border-t border-[color:var(--border-subtle)] md:flex md:border-t-0`}
      >
        <nav aria-label="Admin" className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
          {NAV.map((entry) => {
            if ('href' in entry) {
              const active = linkActive(pathname, entry.href, entry.exact)
              return (
                <Link key={entry.href} href={entry.href} className={linkCls(active)}>
                  {entry.label}
                </Link>
              )
            }
            return (
              <div key={entry.label} className="flex flex-col gap-1">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--text-tertiary)]">
                  {entry.label}
                </p>
                {entry.items.map((item) => {
                  const active = linkActive(pathname, item.href)
                  return (
                    <Link key={item.href} href={item.href} className={linkCls(active)}>
                      {item.label}
                    </Link>
                  )
                })}
              </div>
            )
          })}
        </nav>
        <div className="mt-auto border-t border-[color:var(--border-subtle)] px-3 py-4">
          <Link
            href="/app/admin/settings"
            className={`mb-3 block ${linkCls(linkActive(pathname, '/app/admin/settings'))}`}
          >
            Settings
          </Link>
          {adminEmail ? (
            <p className="truncate px-3 text-xs text-[color:var(--text-tertiary)]" title={adminEmail}>
              {adminEmail}
            </p>
          ) : null}
        </div>
      </div>
    </aside>
  )
}
