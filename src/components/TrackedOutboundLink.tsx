'use client'

import { AnalyticsEvents, trackEvent } from '@/lib/analytics'

export default function TrackedOutboundLink({
  href,
  children,
  className,
  kind,
  experienceId,
}: {
  href: string
  children: React.ReactNode
  className?: string
  kind: 'affiliate' | 'booking'
  experienceId?: string
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel={kind === 'affiliate' ? 'sponsored noopener noreferrer' : 'noopener noreferrer'}
      className={className}
      onClick={() => {
        trackEvent(
          kind === 'affiliate' ? AnalyticsEvents.affiliateClick : AnalyticsEvents.bookingClick,
          experienceId ? { experience_id: experienceId } : undefined
        )
      }}
    >
      {children}
    </a>
  )
}
