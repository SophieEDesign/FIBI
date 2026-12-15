'use client'

import dynamic from 'next/dynamic'
import EmailMarketingShell from '@/components/admin/EmailMarketingShell'

const EmailContactsClient = dynamic(() => import('@/components/EmailContactsClient'), {
  ssr: false,
})

export default function AdminEmailsContactsPage() {
  return (
    <EmailMarketingShell
      title="Contacts"
      subtitle="People you can email — FIBI accounts and website signups."
    >
      <EmailContactsClient embedded />
    </EmailMarketingShell>
  )
}
