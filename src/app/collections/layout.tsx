import type { ReactNode } from 'react'
import PublicShell from '@/components/PublicShell'

export default function CollectionsLayout({ children }: { children: ReactNode }) {
  return <PublicShell>{children}</PublicShell>
}
