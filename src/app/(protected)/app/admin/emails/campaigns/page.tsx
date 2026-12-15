'use client'

import dynamic from 'next/dynamic'
import EmailMarketingShell from '@/components/admin/EmailMarketingShell'

const EmailCampaignsClient = dynamic(() => import('@/components/EmailCampaignsClient'), {
  ssr: false,
})

export default function AdminEmailsCampaignsPage() {
  return (
    <EmailMarketingShell
      title="Emails"
      subtitle="Create, preview, and send marketing emails."
    >
      <EmailCampaignsClient embedded />
    </EmailMarketingShell>
  )
}
