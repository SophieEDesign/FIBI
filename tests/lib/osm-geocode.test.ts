import { describe, expect, it } from 'vitest'
import { locateExperienceWithOsm, type OsmHit, type OsmSearch } from '@/lib/experiences/osm-geocode'

const hit = (latitude: number, longitude: number, label: string): OsmHit => ({ latitude, longitude, label })

function searcher(table: Record<string, OsmHit[]>): OsmSearch {
  return async (query) => table[query] || []
}

const dorset: OsmHit = {
  ...hit(50.8, -2.3, 'Dorset'),
  bounds: { south: 50.5, north: 51.1, west: -3, east: -1.7 },
}
const bridport = hit(50.73, -2.76, 'Bridport')
const input = { name: 'West Bay', city: 'Bridport', region: 'Dorset', country_code: 'GB' }

describe('locateExperienceWithOsm', () => {
  it('skips a same-named place that is far from the town', async () => {
    const match = await locateExperienceWithOsm(
      input,
      searcher({
        Dorset: [dorset],
        'Bridport, Dorset': [bridport],
        'West Bay': [hit(55, -3, 'Elsewhere'), hit(50.71, -2.76, 'West Bay, Dorset')],
      })
    )
    expect(match).toMatchObject({ precision: 'place', label: 'West Bay, Dorset' })
  })

  it('falls back to the town centre', async () => {
    const match = await locateExperienceWithOsm(
      input,
      searcher({ Dorset: [dorset], 'Bridport, Dorset': [bridport] })
    )
    expect(match).toMatchObject({ precision: 'area', label: 'Bridport' })
  })

  it('ignores a town found outside the region', async () => {
    const match = await locateExperienceWithOsm(
      input,
      searcher({ Dorset: [dorset], 'Bridport, Dorset': [hit(56, -4, 'Wrong town')] })
    )
    expect(match).toMatchObject({ precision: 'area', label: 'Dorset' })
  })

  it('rejects a nearby result with an unrelated name', async () => {
    const match = await locateExperienceWithOsm(
      input,
      searcher({
        Dorset: [dorset],
        Bridport: [bridport],
        'West Bay, Bridport': [hit(50.72, -2.75, 'Corner Shop, Bridport')],
      })
    )
    expect(match).toMatchObject({ precision: 'area', label: 'Bridport' })
  })

  it('uses the town for events without a named venue', async () => {
    const match = await locateExperienceWithOsm(
      { ...input, category: 'festival' },
      searcher({
        Dorset: [dorset],
        Bridport: [bridport],
        'West Bay': [hit(50.71, -2.76, 'West Bay')],
      })
    )
    expect(match).toMatchObject({ precision: 'area', label: 'Bridport' })
  })

  it('returns null without any anchor or country', async () => {
    expect(await locateExperienceWithOsm({ name: 'Somewhere' }, searcher({ Somewhere: [dorset] }))).toBeNull()
  })
})
