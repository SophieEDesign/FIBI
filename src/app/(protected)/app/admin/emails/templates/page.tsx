'use client'

import dynamic from 'next/dynamic'
import EmailMarketingShell from '@/components/admin/EmailMarketingShell'

const EmailTemplatesClient = dynamic(() => import('@/components/EmailTemplatesClient'), {
  ssr: false,
})

export default function AdminEmailsTemplatesPage() {
  return (
    <EmailMarketingShell
      title="Templates"
      subtitle="Shared email content library. Campaigns take a snapshot when you pick a template."
    >
      <EmailTemplatesClient embedded />
    </EmailMarketingShell>
  )
}
