import type { Metadata } from 'next'
import GuidesHub from '@/components/guides/GuidesHub'
import { listPublishedGuides } from '@/lib/travel-guides'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Explore guides',
  description: 'Destination guides from FIBI. Save experiences you love into your plans.',
}

export default async function AppGuidesHubPage() {
  const guides = await listPublishedGuides()

  return (
    <main>
      <GuidesHub guides={guides} basePath="/app/guides" />
    </main>
  )
}
