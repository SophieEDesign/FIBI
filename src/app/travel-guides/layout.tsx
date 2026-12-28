import type { ReactNode } from 'react'
import PublicShell from '@/components/PublicShell'

export default function TravelGuidesLayout({ children }: { children: ReactNode }) {
  return (
    <PublicShell>
      <div data-theme="dark" className="guide-theme bg-guide-page">
        {children}
      </div>
    </PublicShell>
  )
}
