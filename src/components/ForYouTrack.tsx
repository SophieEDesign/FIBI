'use client'

import type { MouseEvent, ReactNode } from 'react'
import { AnalyticsEvents, trackEvent } from '@/lib/analytics'

/** Records when someone opens a For you pick. Sends the kind of reason, never the label text. */
export default function ForYouTrack({
  kind,
  reason,
  className = 'contents',
  children,
}: {
  kind: 'experience' | 'board' | 'guide'
  reason?: string | null
  className?: string
  children: ReactNode
}) {
  function onClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null
    if (!target?.closest('a')) return
    trackEvent(AnalyticsEvents.forYouItemOpen, { kind, reason: reason || 'none' })
  }
  return (
    <div className={className} onClick={onClick}>
      {children}
    </div>
  )
}
