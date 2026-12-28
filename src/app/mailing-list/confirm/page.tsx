import { Suspense } from 'react'
import MailingListConfirmClient from '@/components/MailingListConfirmClient'

export const dynamic = 'force-dynamic'

export const metadata = { robots: { index: false, follow: false } }

export default function MailingListConfirmPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[color:var(--bg-inset)]">
      <Suspense
        fallback={
          <div className="max-w-md w-full bg-[color:var(--bg-surface)] rounded-2xl shadow-sm p-8 text-center text-sm text-[color:var(--text-secondary)]">
            Loading…
          </div>
        }
      >
        <MailingListConfirmClient />
      </Suspense>
    </div>
  )
}
