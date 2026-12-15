import { describe, expect, it } from 'vitest'
import { sanitizeEnrichmentPayload } from '@/lib/ai-enrich/parse'

describe('sanitizeEnrichmentPayload', () => {
  it('keeps prices only when a source URL is present', () => {
    const result = sanitizeEnrichmentPayload({
      suggestedTitle: 'Hidden cove',
      suggestedPricePence: 2500,
      suggestedPriceSourceUrl: null,
      confidence: { title: 'high', location: 'medium', category: 'low' },
    })
    expect(result.suggestedPricePence).toBeNull()
    expect(result.suggestedTitle).toBe('Hidden cove')
  })

  it('accepts multiple places', () => {
    const result = sanitizeEnrichmentPayload({
      places: [
        { title: 'Café One', city: 'Lisbon', country: 'Portugal', category: 'restaurant' },
        { title: 'Beach Two', city: 'Cascais', country: 'Portugal', category: 'Beach' },
      ],
    })
    expect(result.places).toHaveLength(2)
    expect(result.suggestedTitle).toBe('Café One')
    expect(result.suggestedCategory).toBe('restaurant')
  })
})
