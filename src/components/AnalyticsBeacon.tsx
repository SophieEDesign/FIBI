'use client'

import { useEffect, useRef } from 'react'
import { AnalyticsEvents, trackEvent } from '@/lib/analytics'

/**
 * Fires a single analytics event on mount (e.g. page views).
 */
export default function AnalyticsBeacon({
  event,
  params,
}: {
  event: string
  params?: Record<string, string | number | boolean | undefined>
}) {
  const fired = useRef(false)
  useEffect(() => {
    if (fired.current) return
    fired.current = true
    trackEvent(event, params)
  }, [event, params])
  return null
}

export function DiscoverViewBeacon({ experienceId }: { experienceId?: string }) {
  return (
    <AnalyticsBeacon
      event={AnalyticsEvents.discoverView}
      params={experienceId ? { experience_id: experienceId } : undefined}
    />
  )
}

export function ShareOpenBeacon({ shareType }: { shareType?: string }) {
  return (
    <AnalyticsBeacon
      event={AnalyticsEvents.shareOpen}
      params={shareType ? { share_type: shareType } : undefined}
    />
  )
}

export function BoardOpenBeacon({ slug }: { slug: string }) {
  return (
    <AnalyticsBeacon
      event={AnalyticsEvents.boardOpen}
      params={{ slug }}
    />
  )
}
