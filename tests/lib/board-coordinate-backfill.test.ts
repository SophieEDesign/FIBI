import { describe, expect, it, vi } from 'vitest'
import {
  geocodeMismatch,
  isLondonFallback,
  locationContext,
  normaliseCountry,
  type GeocodeResult,
} from '@/lib/board-coordinate-backfill'

const stIves: GeocodeResult = {
  latitude: 50.21,
  longitude: -5.48,
  formatted_address: 'Porthmeor Beach, St Ives TR26 1JU, UK',
  city: 'St Ives TRJU',
  country: 'UK',
}

describe('board coordinate backfill', () => {
  it('matches country aliases and codes', () => {
    expect(normaliseCountry('UK')).toBe('united kingdom')
    expect(normaliseCountry('England')).toBe('united kingdom')
    expect(normaliseCountry('GB')).toBe('united kingdom')
    expect(normaliseCountry('FR')).toBe('france')
  })

  it('falls back to the linked experience location', () => {
    expect(locationContext({ location_city: null, location_country: null }, { region: 'Cornwall', country_code: 'GB' }))
      .toEqual({ city: 'Cornwall', country: 'GB' })
    expect(locationContext({ location_city: 'United Kingdom', location_country: 'United Kingdom' }).city).toBeNull()
  })

  it('accepts a matching city without another lookup', async () => {
    const locate = vi.fn()
    expect(await geocodeMismatch({ city: 'St Ives', country: 'United Kingdom' }, stIves, locate)).toBeNull()
    expect(locate).not.toHaveBeenCalled()
  })

  it('accepts a nearby region and flags a distant one', async () => {
    const cornwall = { ...stIves, latitude: 50.26, longitude: -5.05 }
    expect(await geocodeMismatch({ city: 'Cornwall', country: 'UK' }, stIves, async () => cornwall)).toBeNull()
    const york = { ...stIves, latitude: 53.96, longitude: -1.08 }
    expect(await geocodeMismatch({ city: 'York', country: 'UK' }, stIves, async () => york)).toMatch(/miles from York/)
  })

  it('flags the wrong country or missing context', async () => {
    expect(await geocodeMismatch({ city: null, country: 'France' }, stIves, vi.fn())).toMatch(/expected France/)
    expect(await geocodeMismatch({ city: null, country: null }, stIves, vi.fn())).toMatch(/no city or country/)
  })

  it('spots the London fallback', () => {
    expect(isLondonFallback({ latitude: 51.5074, longitude: -0.1278 })).toBe(true)
    expect(isLondonFallback({ latitude: 50, longitude: -5 })).toBe(false)
  })
})
