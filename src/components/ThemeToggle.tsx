'use client'

import { useTheme } from '@/hooks/useTheme'
import type { Theme } from '@/lib/theme'

type ThemeToggleProps = {
  /** Compact icon for headers; segmented control for profile. */
  variant?: 'icon' | 'segmented'
  className?: string
}

export default function ThemeToggle({
  variant = 'segmented',
  className = '',
}: ThemeToggleProps) {
  const { theme, setTheme, toggleTheme, ready } = useTheme()

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-full text-[color:var(--text-secondary)] hover:bg-[color:var(--bg-inset)] hover:text-[color:var(--text-primary)] transition-colors ${className}`}
        aria-label={theme === 'dark' ? 'Switch to light look' : 'Switch to dark look'}
        title={theme === 'dark' ? 'Light look' : 'Dark look'}
      >
        {!ready || theme === 'dark' ? (
          <SunIcon className="h-5 w-5" />
        ) : (
          <MoonIcon className="h-5 w-5" />
        )}
      </button>
    )
  }

  const optionClass = (value: Theme) =>
    `flex-1 h-9 rounded-full text-sm font-medium transition-colors ${
      theme === value
        ? 'bg-[color:var(--bg-raised)] text-[color:var(--text-primary)] shadow-sm'
        : 'text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)]'
    }`

  return (
    <div
      className={`flex rounded-full border border-[color:var(--border-subtle)] bg-[color:var(--bg-inset)] p-1 ${className}`}
      role="group"
      aria-label="Appearance"
    >
      <button
        type="button"
        className={optionClass('dark')}
        aria-pressed={theme === 'dark'}
        onClick={() => setTheme('dark')}
      >
        Dark
      </button>
      <button
        type="button"
        className={optionClass('light')}
        aria-pressed={theme === 'light'}
        onClick={() => setTheme('light')}
      >
        Light
      </button>
    </div>
  )
}

function SunIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  )
}

function MoonIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 14.5A8.5 8.5 0 1111.5 3a7 7 0 009.5 11.5z" />
    </svg>
  )
}
