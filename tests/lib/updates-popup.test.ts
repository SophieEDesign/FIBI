import { describe, expect, it } from 'vitest'
import { shouldSkipUpdatesPopupAutoOpen } from '@/lib/updates-popup'

describe('shouldSkipUpdatesPopupAutoOpen', () => {
  it('keeps the popup quiet on suggest, add, and public boards', () => {
    expect(shouldSkipUpdatesPopupAutoOpen('/suggest')).toBe(true)
    expect(shouldSkipUpdatesPopupAutoOpen('/add')).toBe(true)
    expect(shouldSkipUpdatesPopupAutoOpen('/board/hampshire-adventures')).toBe(true)
    expect(shouldSkipUpdatesPopupAutoOpen('/board/somewhere-completely-different')).toBe(true)
  })

  it('still allows the popup on other public pages', () => {
    expect(shouldSkipUpdatesPopupAutoOpen('/')).toBe(false)
    expect(shouldSkipUpdatesPopupAutoOpen('/discover')).toBe(false)
    expect(shouldSkipUpdatesPopupAutoOpen('/collections')).toBe(false)
    expect(shouldSkipUpdatesPopupAutoOpen('/travel-guides/mallorca-hidden-gems')).toBe(false)
  })
})
