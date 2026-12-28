import type { Metadata } from 'next'
import PublicShell from '@/components/PublicShell'

export const metadata: Metadata = {
  title: 'Suggest a place or event',
  description:
    'Know somewhere worth the journey? Share the basics and our team will verify the details for Discover.',
  alternates: { canonical: '/suggest' },
}

export default function SuggestLayout({ children }: { children: React.ReactNode }) {
  return <PublicShell>{children}</PublicShell>
}
