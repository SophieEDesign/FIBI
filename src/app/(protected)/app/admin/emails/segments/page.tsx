'use client'

import dynamic from 'next/dynamic'
import EmailMarketingShell from '@/components/admin/EmailMarketingShell'

const EmailSegmentsClient = dynamic(() => import('@/components/EmailSegmentsClient'), {
  ssr: false,
})

export default function AdminEmailsSegmentsPage() {
  return (
    <EmailMarketingShell
      title="Segments"
      subtitle="Reusable audiences for campaigns. Always limited to marketing opt-in."
    >
      <EmailSegmentsClient embedded />
    </EmailMarketingShell>
  )
}
