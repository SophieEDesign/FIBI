/** Shared token-based classes for the Plans page. */

export const focusRing =
  'focus-visible:outline-none focus-visible:shadow-[var(--focus-ring)]'

export const primaryButton = `inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-4 text-sm font-medium text-[color:var(--accent-fg)] transition-colors duration-fast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`

export const secondaryButton = `inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[color:var(--border-default)] bg-[color:var(--surface-card)] px-4 text-sm font-medium text-[color:var(--text-primary)] transition-colors duration-fast hover:bg-[color:var(--surface-card-hover)] disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`

export const iconButton = `inline-grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors duration-fast ${focusRing}`

export const detailCard =
  'overflow-hidden rounded-2xl border border-[color:var(--border-subtle)] bg-[color:var(--surface-card)] text-[color:var(--text-primary)]'

export const fieldClass = `min-w-0 rounded-xl border border-[color:var(--border-default)] bg-[color:var(--bg-surface)] px-3 py-2 text-sm text-[color:var(--text-primary)] ${focusRing}`
