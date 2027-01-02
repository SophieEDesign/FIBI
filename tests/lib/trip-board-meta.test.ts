import { describe, expect, it } from 'vitest'
import { formatPlaceWhen, formatTripDates, hasInvertedDates, planTypeLabel, tripCoverUrl, tripLocationHint } from '@/lib/trip-board-meta'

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

describe('plan covers and types', () => {
  const place = (o: Record<string, unknown>) => o as never

  it('shows both years and flags an inverted range', () => {
    expect(formatTripDates('2026-05-25', '2026-02-28')).toBe('25 May 2026 – 28 Feb 2026')
    expect(hasInvertedDates('2026-05-25', '2026-02-28')).toBe(true)
    expect(hasInvertedDates('2026-05-25', '2026-05-25')).toBe(false)
    expect(hasInvertedDates('2026-05-25', null)).toBe(false)
  })

  it('labels dated plans as trips and undated ones as boards', () => {
    expect(planTypeLabel({ start_date: '2026-05-25', end_date: null })).toBe('Trip')
    expect(planTypeLabel({ start_date: null, end_date: null })).toBe('Board')
  })

  it('skips brand images and checks every place in plan order', () => {
    const places = [
      place({ trip_position: 2, thumbnail_url: 'https://img.test/late.jpg' }),
      place({ trip_position: 0, thumbnail_url: 'https://www.fibi.world/hero-image.png' }),
      place({ trip_position: 1, screenshot_url: 'https://img.test/first.jpg' }),
    ]
    expect(tripCoverUrl({ cover_image_url: '/Fibi.world.png' }, places)).toBe('https://img.test/first.jpg')
    expect(tripCoverUrl({ cover_image_url: 'https://img.test/cover.jpg' }, places)).toBe('https://img.test/cover.jpg')
    expect(
      tripCoverUrl({ cover_image_url: 'https://img.test/cover.jpg' }, places, new Set(['https://img.test/cover.jpg']))
    ).toBe('https://img.test/first.jpg')
    expect(tripCoverUrl({ cover_image_url: '/hero-image.png' }, [place({})])).toBeNull()
  })
})

describe('plan location and festival notes', () => {
  const place = (o: Record<string, unknown>) => o as never

  it('does not join a city from one stop with a country from another', () => {
    expect(
      tripLocationHint([
        place({ location_city: 'Amsterdam', location_country: null }),
        place({ location_city: 'Marne-la-Vallée', location_country: 'France' }),
      ])
    ).toBeNull()
  })

  it('uses the board region for a multi-city plan', () => {
    expect(
      tripLocationHint(
        [
          place({ location_city: 'Amsterdam' }),
          place({ location_city: 'Paris', location_country: 'France' }),
        ],
        'Europe'
      )
    ).toBe('Europe')
  })

  it('shows a usually-held note when dates are missing', () => {
    expect(formatPlaceWhen(null, null, 'Usually held from late November to December')).toBe(
      'Usually held from late November to December'
    )
    expect(formatPlaceWhen('2027-08-04', '2027-08-08', 'Usually held in August')).toBe('4 Aug – 8 Aug 2027')
    expect(formatPlaceWhen(null, null, 'check dates')).toBeNull()
    expect(formatPlaceWhen(null, null, 'Not date-specific; check hours')).toBeNull()
  })
})
