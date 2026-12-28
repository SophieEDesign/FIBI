'use client'

import { useEffect } from 'react'
import {
  clearAnalyticsCookies,
  hasAnalyticsConsent,
  onCookieConsentChange,
} from '@/lib/cookie-consent'

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

function setDisabled(id: string, disabled: boolean): void {
  ;(window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = disabled
}

/**
 * Loads Google Analytics (gtag) only when:
 * - Admin has set a GA Measurement ID in site settings, and
 * - The user has accepted analytics cookies (cookie_consent === 'accepted').
 * Renders nothing; injects script and config from the client.
 */
export default function GoogleAnalytics() {
  useEffect(() => {
    let allowed = hasAnalyticsConsent()
    let loadedId: string | null = null
    let loading = false
    let unmounted = false

    const load = () => {
      if (loadedId) {
        setDisabled(loadedId, false)
        window.gtag?.('consent', 'update', { analytics_storage: 'granted' })
        return
      }
      if (loading) return
      loading = true

      fetch('/api/site-meta', { cache: 'no-store' })
        .then((res) => res.json())
        .then((data: { gaMeasurementId?: string | null }) => {
          const id = data?.gaMeasurementId
          if (!id || typeof id !== 'string' || !allowed || unmounted) return

          loadedId = id
          setDisabled(id, false)
          window.dataLayer = window.dataLayer || []
          // gtag.js only reads Arguments objects from dataLayer.
          const gtag: (...args: unknown[]) => void = function () {
            // eslint-disable-next-line prefer-rest-params
            window.dataLayer?.push(arguments)
          }
          window.gtag = gtag
          gtag('js', new Date())
          gtag('config', id)

          const script = document.createElement('script')
          script.async = true
          script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`
          document.head.appendChild(script)
        })
        .catch(() => {})
        .finally(() => {
          loading = false
        })
    }

    const stop = () => {
      if (loadedId) {
        window.gtag?.('consent', 'update', { analytics_storage: 'denied' })
        setDisabled(loadedId, true)
      }
      clearAnalyticsCookies()
    }

    if (allowed) load()
    else clearAnalyticsCookies()

    const unsubscribe = onCookieConsentChange((value) => {
      allowed = value === 'accepted'
      if (allowed) load()
      else stop()
    })

    return () => {
      unmounted = true
      unsubscribe()
    }
  }, [])

  return null
}
