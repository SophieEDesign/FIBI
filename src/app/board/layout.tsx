import type { ReactNode } from 'react'
import PublicShell from '@/components/PublicShell'

export default function BoardLayout({ children }: { children: ReactNode }) {
  return <PublicShell>{children}</PublicShell>
}
