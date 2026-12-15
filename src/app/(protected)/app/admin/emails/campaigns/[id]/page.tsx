'use client'

import dynamic from 'next/dynamic'
import { useParams } from 'next/navigation'
import EmailMarketingShell from '@/components/admin/EmailMarketingShell'

const EmailCampaignDetailClient = dynamic(
  () => import('@/components/EmailCampaignDetailClient'),
  { ssr: false }
)

export default function AdminEmailCampaignDetailPage() {
  const params = useParams()
  const campaignId = typeof params?.id === 'string' ? params.id : ''

  if (!campaignId) return null

  return (
    <EmailMarketingShell title="Campaign" subtitle="Edit, preview, and send.">
      <EmailCampaignDetailClient campaignId={campaignId} embedded />
    </EmailMarketingShell>
  )
}
