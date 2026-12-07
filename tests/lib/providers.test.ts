import { describe, expect, it } from 'vitest'
import { createProviders, describeProviders, liveRequested } from '@/lib/providers'

const eastleigh = { lat: 50.9697, lng: -1.3504 }
const bath = { lat: 51.3811, lng: -2.359 }

describe('providers (scaffolding)', () => {
  it('never reports a live provider, even when every flag is on', () => {
    const env = {
      ENABLE_LIVE_PROVIDERS: 'true',
      ENABLE_PROVIDER_FLIGHTS: 'true',
      ENABLE_PROVIDER_RAIL: 'true',
      ENABLE_PROVIDER_STAYS: 'true',
      ENABLE_PROVIDER_TICKETS: 'true',
      ENABLE_PROVIDER_EVENTS: 'true',
    }
    expect(liveRequested('flights', env)).toBe(true)
    expect(describeProviders(env).every((p) => p.mode !== 'live')).toBe(true)
  })

  it('needs both the master flag and the per-kind flag to ask for live', () => {
    expect(liveRequested('rail', { ENABLE_PROVIDER_RAIL: 'true' })).toBe(false)
    expect(liveRequested('rail', { ENABLE_LIVE_PROVIDERS: 'true' })).toBe(false)
  })

  it('gives a labelled rail estimate as a range, never an exact fare', async () => {
    const { rail } = createProviders({})
    const result = await rail.quote({
      from: eastleigh,
      to: bath,
      date: null,
      party: { adults: 2, childAges: [8] },
      returnTrip: true,
    })
    expect(result.quote?.status).toBe('estimated')
    expect(result.quote!.highPence).toBeGreaterThan(result.quote!.lowPence)
  })

  it('does not price flights, ferries or stays. It asks for a figure instead', async () => {
    const providers = createProviders({})
    const journey = { from: eastleigh, to: bath, date: null, party: { adults: 1, childAges: [] }, returnTrip: true }
    expect((await providers.flights.quote(journey)).quote).toBeNull()
    expect((await providers.ferries.quote(journey)).quote).toBeNull()
    expect(
      (await providers.stays.quote({ where: bath, nights: 2, month: 8, party: { adults: 2, childAges: [] } })).quote
    ).toBeNull()
  })

  it('leaves a missing ticket price unpriced rather than zero', async () => {
    const { tickets } = createProviders({})
    const result = await tickets.quote({ experienceId: 'o2-concert', party: { adults: 1, childAges: [] }, date: null })
    expect(result.quote).toBeNull()
  })

  it('does not invent dated events', async () => {
    const { events } = createProviders({})
    const result = await events.list({ near: null, from: null, to: null, categories: [] })
    expect(result.quote).toEqual([])
  })

  it('passes links through with no affiliate tag', () => {
    const { affiliate } = createProviders({})
    expect(affiliate.link('https://example.com/x')).toEqual({ url: 'https://example.com/x', disclosure: null })
  })
})
