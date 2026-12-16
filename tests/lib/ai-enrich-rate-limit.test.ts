import { describe, expect, it } from 'vitest'
import {
  allowEnrichRequest,
  cacheKeyForEnrich,
  getCachedEnrich,
  setCachedEnrich,
} from '@/lib/ai-enrich/rate-limit'

describe('ai enrich rate limit and cache', () => {
  it('allows under the per-window cap then blocks', () => {
    const key = `test-ip-${Date.now()}-${Math.random()}`
    for (let i = 0; i < 20; i++) {
      expect(allowEnrichRequest(key)).toBe(true)
    }
    expect(allowEnrichRequest(key)).toBe(false)
  })

  it('caches and returns enrich payloads by key', () => {
    const key = cacheKeyForEnrich({
      url: 'https://example.com/place',
      title: 'Coast walk',
      description: 'A calm path',
      multiPlace: false,
    })
    setCachedEnrich(key, { suggestedTitle: 'Coast walk' })
    expect(getCachedEnrich(key)).toEqual({ suggestedTitle: 'Coast walk' })
  })
})
