import { describe, expect, it } from 'vitest'
import { mergeExperienceCoords } from '@/lib/board-place-coords'

describe('mergeExperienceCoords', () => {
  it('fills missing coordinates from a matching published experience', () => {
    const items = mergeExperienceCoords(
      [
        {
          title: 'The Eden Project',
          experience_slug: 'eden-project',
          latitude: null,
          longitude: null,
          location_city: null,
        },
      ],
      [
        {
          slug: 'eden-project',
          latitude: 50.3624,
          longitude: -4.7447,
          city: 'St Austell',
          formatted_address: 'Bodelva, Cornwall',
        },
      ]
    )

    expect(items[0]).toMatchObject({
      latitude: 50.3624,
      longitude: -4.7447,
      location_city: 'St Austell',
      formatted_address: 'Bodelva, Cornwall',
    })
  })

  it('keeps coordinates that the board item already has', () => {
    const items = mergeExperienceCoords(
      [
        {
          experience_slug: 'eden-project',
          latitude: 50.1,
          longitude: -5.1,
        },
      ],
      [{ slug: 'eden-project', latitude: 50.3624, longitude: -4.7447 }]
    )
    expect(items[0].latitude).toBe(50.1)
    expect(items[0].longitude).toBe(-5.1)
  })
})
