'use client'

import dynamic from 'next/dynamic'
import EmailMarketingShell from '@/components/admin/EmailMarketingShell'

const EmailLogClient = dynamic(() => import('@/components/EmailLogClient'), { ssr: false })

export default function AdminEmailsActivityPage() {
  return (
    <EmailMarketingShell
      title="Activity"
      subtitle="Every send lands here — campaigns, automations, and one-offs."
    >
      <EmailLogClient embedded />
    </EmailMarketingShell>
  )
}
