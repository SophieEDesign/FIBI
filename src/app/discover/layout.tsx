import type { Metadata } from 'next'
import PublicShell from '@/components/PublicShell'

export const metadata: Metadata = {
  title: 'Discover things to do, with the cost worked out',
  description:
    'Find days out, weekends away, festivals and more. Enter where you are starting from, who is coming and your budget, and see roughly what it would cost.',
}

export default function DiscoverLayout({ children }: { children: React.ReactNode }) {
  return <PublicShell>{children}</PublicShell>
}
