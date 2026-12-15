'use client'

import dynamic from 'next/dynamic'
import EmailMarketingShell from '@/components/admin/EmailMarketingShell'

const EmailAutomationsClient = dynamic(() => import('@/components/EmailAutomationsClient'), {
  ssr: false,
})

export default function AdminEmailsAutomationsPage() {
  return (
    <EmailMarketingShell
      title="Automations"
      subtitle="One-step flows: when something happens, wait, then send a template."
    >
      <EmailAutomationsClient embedded />
    </EmailMarketingShell>
  )
}
