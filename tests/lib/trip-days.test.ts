import { describe, expect, it } from 'vitest'
import {
  UNPLANNED_DAY,
  buildPlanDayTabs,
  dayDropId,
  parseDayDropId,
  tripDayKeys,
  validateTripDates,
  itemDayKey,
  sortTripPlacesByDay,
} from '@/lib/trip-days'
import type { SavedItem } from '@/types/database'

function item(partial: Partial<SavedItem> & { id: string }): SavedItem {
  return {
    user_id: 'u1',
    url: 'https://example.com',
    title: 'Place',
    created_at: '2026-01-01T00:00:00Z',
    planned_date: null,
    itinerary_id: 'trip1',
    trip_position: null,
    ...partial,
  } as SavedItem
}

describe('tripDayKeys', () => {
  it('builds inclusive range', () => {
    expect(tripDayKeys('2026-06-01', '2026-06-03')).toEqual([
      '2026-06-01',
      '2026-06-02',
      '2026-06-03',
    ])
  })

  it('returns empty when end before start', () => {
    expect(tripDayKeys('2026-06-03', '2026-06-01')).toEqual([])
  })
})

describe('validateTripDates', () => {
  it('flags reversed dates', () => {
    expect(validateTripDates('2026-06-03', '2026-06-01')).toBe(
      'End date should be on or after the start.'
    )
  })

  it('allows equal dates', () => {
    expect(validateTripDates('2026-06-01', '2026-06-01')).toBeNull()
  })
})

describe('sort and buckets', () => {
  it('sorts planned before unplanned', () => {
    const items = [
      item({ id: 'a', planned_date: null, trip_position: 0 }),
      item({ id: 'b', planned_date: '2026-06-02', trip_position: 1 }),
      item({ id: 'c', planned_date: '2026-06-01', trip_position: 2 }),
    ]
    expect(sortTripPlacesByDay(items).map((i) => i.id)).toEqual(['c', 'b', 'a'])
    expect(itemDayKey(items[0])).toBe(UNPLANNED_DAY)
  })
})

describe('buildPlanDayTabs', () => {
  it('includes range days and unplanned', () => {
    const tabs = buildPlanDayTabs(
      [item({ id: 'a', planned_date: '2026-06-01', trip_position: 0 })],
      '2026-06-01',
      '2026-06-02'
    )
    expect(tabs.map((t) => t.key)).toEqual(['2026-06-01', '2026-06-02', UNPLANNED_DAY])
    expect(tabs[0].count).toBe(1)
  })
})

describe('day drop ids', () => {
  it('round-trips', () => {
    expect(parseDayDropId(dayDropId('2026-06-01'))).toBe('2026-06-01')
    expect(parseDayDropId(dayDropId(UNPLANNED_DAY))).toBe(UNPLANNED_DAY)
  })
})
