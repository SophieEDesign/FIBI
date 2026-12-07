import type { Metadata } from 'next'
import PublicShell from '@/components/PublicShell'

export const metadata: Metadata = {
  title: 'What would you love to do?',
  description:
    'Find days out, weekends away, festivals and more. Enter where you are starting from, who is coming and your budget, and see roughly what it would cost.',
}

export default function DiscoverLayout({ children }: { children: React.ReactNode }) {
  return <PublicShell>{children}</PublicShell>
}
