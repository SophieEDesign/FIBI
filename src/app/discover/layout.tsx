import type { Metadata } from 'next'
import PublicShell from '@/components/PublicShell'

export const metadata: Metadata = {
  title: 'What would you love to do?',
  description:
    'Discover days out, weekends away, festivals and hidden gems. Browse freely, then plan when you are ready — with optional personalised estimates.',
}

export default function DiscoverLayout({ children }: { children: React.ReactNode }) {
  return <PublicShell>{children}</PublicShell>
}
