'use client'

import Link from 'next/link'
import CookieSettingsButton from '@/components/CookieSettingsButton'
import { usePathname } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import BottomNavigation from '@/components/BottomNavigation'
import UpdatesSignupPopup from '@/components/UpdatesSignupPopup'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { publicAuthHref } from '@/lib/auth-redirect'
import { useAuth } from '@/lib/useAuth'

const APP_LINKS = [
  { href: '/discover', label: 'Discover' },
  { href: '/travel-guides', label: 'Guides' },
  { href: '/collections', label: 'For you' },
  { href: '/suggest', label: 'Suggest' },
  { href: '/app', label: 'Saved' },
  { href: '/app/map', label: 'Map' },
  { href: '/app/calendar', label: 'Plans' },
  { href: '/profile', label: 'Profile' },
]

const PUBLIC_LINKS = [
  { href: '/discover', label: 'Explore' },
  { href: '/travel-guides', label: 'Guides' },
  { href: '/collections', label: 'Collections' },
  { href: '/suggest', label: 'Suggest' },
]

function publicLinkActive(pathname: string | null, href: string): boolean {
  if (href === '/collections') {
    return Boolean(pathname?.startsWith('/collections') || pathname?.startsWith('/board/'))
  }
  return Boolean(pathname?.startsWith(href))
}

/**
 * Wrapper for pages anyone can open without signing in, such as Discover.
 * Same dark navy and sky-blue look as the homepage. Signed-in people get the app navigation.
 */
export default function PublicShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const pathname = usePathname()
  const signedIn = !loading && !!user && !isAnonymousUser(user)
  const [updatesOpenSignal, setUpdatesOpenSignal] = useState(0)

  return (
    <div className="min-h-screen bg-night-950 text-mist">
      <header className="sticky top-0 z-30 bg-night-950/80 backdrop-blur-xl backdrop-saturate-150 border-b border-night-800">
        <div className="max-w-[1120px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href={signedIn ? '/app' : '/'} className="flex items-center gap-2.5" aria-label="FIBI home">
            <img src="/fibi-mark.png" alt="FIBI" className="h-7 w-auto" />
            <span className="text-[16px] font-semibold tracking-[0.11em] text-mist">FIBI</span>
          </Link>

          {signedIn ? (
            <nav className="hidden md:flex items-center gap-0.5 lg:gap-1" aria-label="Main">
              {APP_LINKS.map((link) => {
                const active =
                  link.href === '/app'
                    ? pathname === '/app'
                    : link.href === '/collections'
                      ? Boolean(
                          pathname?.startsWith('/collections') || pathname?.startsWith('/board/')
                        )
                      : Boolean(pathname?.startsWith(link.href))
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? 'page' : undefined}
                    className={`px-2.5 lg:px-4 h-10 inline-flex items-center whitespace-nowrap rounded-full text-sm font-medium transition-colors ${
                      active ? 'bg-sky-400 text-night-950' : 'text-mist-muted hover:bg-night-800 hover:text-mist'
                    }`}
                  >
                    {link.label}
                  </Link>
                )
              })}
            </nav>
          ) : null}
          {signedIn ? (
            <Link
              href="/travel-guides"
              aria-current={publicLinkActive(pathname, '/travel-guides') ? 'page' : undefined}
              className={`md:hidden px-3.5 h-9 inline-flex items-center rounded-full text-sm font-medium transition-colors ${
                publicLinkActive(pathname, '/travel-guides')
                  ? 'bg-sky-400 text-night-950'
                  : 'text-mist-muted hover:bg-night-800 hover:text-mist'
              }`}
            >
              Guides
            </Link>
          ) : (
            <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Main">
              {PUBLIC_LINKS.map((link) => {
                const active = publicLinkActive(pathname, link.href)
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`hidden sm:inline-flex px-4 h-10 items-center rounded-full text-sm font-medium transition-colors ${
                      active
                        ? 'bg-night-800 text-mist'
                        : 'text-mist-muted hover:bg-night-800 hover:text-mist'
                    }`}
                    aria-current={active ? 'page' : undefined}
                  >
                    {link.label}
                  </Link>
                )
              })}
              <Link href="/saved" className="hidden sm:inline-flex px-4 h-10 items-center rounded-full text-sm font-medium text-mist-muted hover:bg-night-800 hover:text-mist transition-colors">
                Saved
              </Link>
              <Link href={publicAuthHref('/login', pathname)} className="px-3 sm:px-4 h-10 inline-flex items-center rounded-full text-sm font-medium text-mist hover:bg-night-800 transition-colors">
                Sign in
              </Link>
              <Link href={publicAuthHref('/signup', pathname)} className="px-4 h-10 inline-flex items-center rounded-full text-sm font-medium bg-sky-400 text-night-950 hover:bg-sky-300 transition-colors">
                Join free
              </Link>
            </nav>
          )}
        </div>

        {!signedIn ? (
          <nav className="sm:hidden border-t border-night-800" aria-label="Sections">
            <div className="max-w-[1120px] mx-auto px-5 h-10 flex items-center gap-0.5 overflow-x-auto">
              {PUBLIC_LINKS.map((link) => {
                const active = publicLinkActive(pathname, link.href)
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? 'page' : undefined}
                    className={`px-3 h-8 inline-flex items-center shrink-0 rounded-full text-[13px] transition-colors ${
                      active
                        ? 'bg-night-800 text-mist'
                        : 'text-mist-muted hover:bg-night-800 hover:text-mist'
                    }`}
                  >
                    {link.label}
                  </Link>
                )
              })}
            </div>
          </nav>
        ) : null}
      </header>

      <main className={signedIn ? 'pb-24 md:pb-0' : ''}>{children}</main>

      <footer className="border-t border-night-800 mt-16">
        <div className="max-w-[1120px] mx-auto px-5 sm:px-8 py-8 text-xs text-mist-faint space-y-2">
          <p>
            Prices on FIBI are estimates shown as ranges, not live quotes. Check the official site before you book.
          </p>
          <p className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href="/collections" className="text-sky-300 hover:text-sky-200">For you</Link>
            <Link href="/travel-guides" className="text-sky-300 hover:text-sky-200">Guides</Link>
            <Link href="/suggest" className="text-sky-300 hover:text-sky-200">Suggest an experience</Link>
            {!signedIn ? (
              <button
                type="button"
                onClick={() => setUpdatesOpenSignal((n) => n + 1)}
                className="text-sky-300 hover:text-sky-200"
              >
                Get updates
              </button>
            ) : null}
            <Link href="/privacy" className="text-sky-300 hover:text-sky-200">Privacy</Link>
            <Link href="/terms" className="text-sky-300 hover:text-sky-200">Terms</Link>
            <CookieSettingsButton className="text-sky-300 hover:text-sky-200" />
          </p>
        </div>
      </footer>

      {signedIn ? <BottomNavigation /> : null}
      {!signedIn ? <UpdatesSignupPopup openSignal={updatesOpenSignal} /> : null}
    </div>
  )
}
