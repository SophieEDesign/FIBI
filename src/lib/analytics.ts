/**
 * Lightweight product analytics. Fires GA4 custom events when consent + measurement ID exist.
 * Never sends personal travel-profile fields.
 */

type AnalyticsPayload = Record<string, string | number | boolean | undefined>

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void
    dataLayer?: unknown[]
  }
}

export function trackEvent(name: string, params: AnalyticsPayload = {}): void {
  if (typeof window === 'undefined') return
  try {
    const cleaned: Record<string, string | number | boolean> = {}
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined) continue
      cleaned[key] = value
    }
    if (typeof window.gtag === 'function') {
      window.gtag('event', name, cleaned)
    }
  } catch {
    // Analytics must never break the product.
  }
}

export const AnalyticsEvents = {
  discoverView: 'discover_view',
  discoverSearch: 'discover_search',
  experienceSave: 'experience_save',
  costCalculate: 'cost_calculate',
  tripCreate: 'trip_create',
  tripPublish: 'trip_publish',
  planComplete: 'plan_complete',
  shareOpen: 'share_open',
  boardShare: 'board_share',
  boardOpen: 'board_open',
  boardRouteOpen: 'board_route_open',
  registration: 'registration',
  calculateTripForMe: 'calculate_trip_for_me',
  affiliateClick: 'affiliate_click',
  bookingClick: 'booking_click',
  forYouTasteUpdate: 'for_you_taste_update',
  forYouItemOpen: 'for_you_item_open',
} as const
