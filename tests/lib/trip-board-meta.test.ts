import { describe, expect, it } from 'vitest'
import { formatTripDates } from '@/lib/trip-board-meta'

describe('formatTripDates', () => {
  it('returns null without dates', () => {
    expect(formatTripDates(null, null)).toBeNull()
    expect(formatTripDates(undefined, '')).toBeNull()
  })

  it('formats a range in the same year', () => {
    expect(formatTripDates('2026-06-12', '2026-06-15')).toBe('12 Jun – 15 Jun 2026')
  })

  it('shows both years for a range across years', () => {
    expect(formatTripDates('2026-12-30', '2027-01-02')).toBe('30 Dec 2026 – 2 Jan 2027')
  })

  it('includes the year for a single date', () => {
    expect(formatTripDates('2026-06-12', null)).toBe('12 Jun 2026')
    expect(formatTripDates(null, '2026-06-15')).toBe('15 Jun 2026')
    expect(formatTripDates('2026-06-12', '2026-06-12')).toBe('12 Jun 2026')
  })
})
