'use client'

import dynamic from 'next/dynamic'

const EmailCampaignsClient = dynamic(() => import('@/components/EmailCampaignsClient'), {
  ssr: false,
})

export default function AdminEmailsCampaignsPage() {
  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <EmailCampaignsClient />
      </div>
    </div>
  )
}
