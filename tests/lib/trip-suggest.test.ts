import { describe, expect, it } from 'vitest'
import { suggestDayPlan } from '@/lib/trip-suggest'

describe('suggestDayPlan', () => {
  it('orders places by proximity and chunks into days', () => {
    const days = suggestDayPlan(
      [
        { id: 'east', latitude: 51.5, longitude: 0.2 },
        { id: 'west', latitude: 51.5, longitude: -0.2 },
        { id: 'mid', latitude: 51.5, longitude: 0 },
        { id: 'far', latitude: 51.6, longitude: 0.25 },
      ],
      { placesPerDay: 2 }
    )
    expect(days).toHaveLength(2)
    expect(days[0].placeIds[0]).toBe('west')
    expect(days.flatMap((d) => d.placeIds)).toHaveLength(4)
  })
})
