import type { Metadata } from 'next'
import PublicShell from '@/components/PublicShell'

export const metadata: Metadata = {
  title: 'Share a place you love',
  description:
    'Found somewhere worth remembering? Send it our way. A link or a name is enough, and our team checks every suggestion before it appears on FIBI.',
  alternates: { canonical: '/suggest' },
}

export default function SuggestLayout({ children }: { children: React.ReactNode }) {
  return <PublicShell>{children}</PublicShell>
}
