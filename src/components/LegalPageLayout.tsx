import Link from 'next/link'

interface LegalPageLayoutProps {
  title: string
  lastUpdated: string
  children: React.ReactNode
}

/**
 * Shared layout for legal pages (Privacy Policy, Terms). Provides consistent
 * container, back-to-home link, title, and last-updated date.
 */
export default function LegalPageLayout({ title, lastUpdated, children }: LegalPageLayoutProps) {
  return (
    <div className="min-h-screen bg-[color:var(--bg-page)]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <Link
          href="/app"
          className="inline-block text-sm text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)] mb-6 transition-colors"
        >
          ← Back to FIBI
        </Link>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[color:var(--text-primary)] mb-2">{title}</h1>
        <p className="text-sm text-[color:var(--text-secondary)] mb-8">Last updated: {lastUpdated}</p>
        <div className="bg-[color:var(--bg-surface)] border border-[color:var(--border-subtle)] rounded-2xl shadow-sm p-6 sm:p-8 text-[color:var(--text-secondary)] text-sm sm:text-base leading-relaxed space-y-6 [&_strong]:text-[color:var(--text-primary)]">
          {children}
        </div>
      </div>
    </div>
  )
}
