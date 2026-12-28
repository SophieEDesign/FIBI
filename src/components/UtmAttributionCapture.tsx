'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { getCookieConsent, onCookieConsentChange, type CookieConsent } from '@/lib/cookie-consent'
import {
  clearStoredGuideAttribution,
  getGuideAttributionFromCookie,
  syncGuideAttributionWithConsent,
} from '@/lib/guide-attribution'
import {
  PENDING_ATTRIBUTION_COOKIE,
  captureUtmAttribution,
  clearUtmAttribution,
  getUtmAttributionFromCookie,
  syncUtmAttributionWithConsent,
} from '@/lib/utm-attribution'

function flushPendingAttribution(): void {
  if (!document.cookie.includes(`${PENDING_ATTRIBUTION_COOKIE}=`)) return
  document.cookie = `${PENDING_ATTRIBUTION_COOKIE}=; path=/; max-age=0; SameSite=Lax`
  if (!getUtmAttributionFromCookie() && !getGuideAttributionFromCookie()) return
  fetch('/api/auth/attribute-guide', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  }).catch(() => {})
}

export default function UtmAttributionCapture() {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const consent = useRef<CookieConsent | null>(null)

  useEffect(() => {
    consent.current = getCookieConsent()
    if (consent.current !== 'accepted') {
      clearUtmAttribution()
      // The page's own effect may already have queued a guide, so only drop a stale cookie.
      clearStoredGuideAttribution()
    }
    flushPendingAttribution()
    return onCookieConsentChange((value) => {
      consent.current = value
      syncUtmAttributionWithConsent(value)
      syncGuideAttributionWithConsent(value)
    })
  }, [])

  useEffect(() => {
    captureUtmAttribution(new URLSearchParams(search), consent.current)
  }, [pathname, search])

  return null
}
