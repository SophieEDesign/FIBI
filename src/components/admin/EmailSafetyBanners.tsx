import Link from 'next/link'
import { MISSING_FOOTER_MESSAGE } from '@/lib/email-footer-address'

const BANNER = 'rounded-xl bg-[#FDF3D2] px-3 py-2.5 text-sm text-[#8C6500]'

export function FooterAddressWarning({ className = 'mb-4' }: { className?: string }) {
  return (
    <p className={`${BANNER} ${className}`} role="status">
      {MISSING_FOOTER_MESSAGE}{' '}
      <Link href="/app/admin/settings" className="font-medium underline">
        Open Settings
      </Link>
    </p>
  )
}

export function DeliverySyncWarning() {
  return (
    <p className={`${BANNER} mb-4`} role="status">
      Delivery results aren&apos;t syncing from Resend, so bounces and spam complaints may not be
      suppressed automatically. Check the Resend API key has full access.{' '}
      <Link href="/app/admin/emails/activity" className="font-medium underline">
        Open Email log
      </Link>
    </p>
  )
}
