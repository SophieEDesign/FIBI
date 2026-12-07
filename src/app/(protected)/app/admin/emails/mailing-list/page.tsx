'use client'

import dynamic from 'next/dynamic'

const MailingListAdminClient = dynamic(() => import('@/components/MailingListAdminClient'), {
  ssr: false,
})

export default function AdminMailingListPage() {
  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <MailingListAdminClient />
      </div>
    </div>
  )
}
