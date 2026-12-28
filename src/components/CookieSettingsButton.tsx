'use client'

import { withdrawCookieConsent } from '@/lib/cookie-consent'

export default function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={withdrawCookieConsent} className={className}>
      Cookie settings
    </button>
  )
}
