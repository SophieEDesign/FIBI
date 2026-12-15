'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'

const EmailSegmentsClient = dynamic(() => import('@/components/EmailSegmentsClient'), {
  ssr: false,
})
const MailingListAdminClient = dynamic(() => import('@/components/MailingListAdminClient'), {
  ssr: false,
})

type Tab = 'segments' | 'subscribers'

export default function AdminEmailsAudiencesPage() {
  const [tab, setTab] = useState<Tab>('segments')

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Audiences</h1>
          <p className="mt-1 text-sm text-gray-600">
            Account segments for campaigns, and website subscribers who signed up without an
            account.
          </p>
        </div>

        <div className="border-b border-gray-200">
          <nav className="flex gap-4" aria-label="Audience types">
            <button
              type="button"
              onClick={() => setTab('segments')}
              className={`pb-3 text-sm font-medium border-b-2 -mb-px ${
                tab === 'segments'
                  ? 'border-gray-900 text-gray-900'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              Account segments
            </button>
            <button
              type="button"
              onClick={() => setTab('subscribers')}
              className={`pb-3 text-sm font-medium border-b-2 -mb-px ${
                tab === 'subscribers'
                  ? 'border-gray-900 text-gray-900'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              Website subscribers
            </button>
          </nav>
        </div>

        {tab === 'segments' ? (
          <div>
            <p className="mb-4 text-sm text-gray-600">
              Reusable filters for people with FIBI accounts and marketing opt-in. Used by
              campaigns.
            </p>
            <EmailSegmentsClient />
          </div>
        ) : (
          <div>
            <p className="mb-4 text-sm text-amber-900 bg-amber-50 rounded-md px-3 py-2">
              Website subscribers are separate from opted-in account holders. Campaigns currently
              send to account audiences only.
            </p>
            <MailingListAdminClient />
          </div>
        )}
      </div>
    </div>
  )
}
