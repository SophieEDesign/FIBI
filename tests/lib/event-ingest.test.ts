import { describe, expect, it } from 'vitest'
import {
  occurrenceShouldExpire,
  toOccurrenceUpsertRows,
  validateEventImportOccurrence,
} from '@/lib/events/ingest'

describe('event ingest', () => {
  it('requires verified dates and attribution', () => {
    expect(
      validateEventImportOccurrence({
        occurrenceKey: '2026-07-01',
        startDate: '2026-07-01',
        sourceAttribution: '',
        datesVerified: true,
      })
    ).toMatch(/sourceAttribution/)

    expect(
      validateEventImportOccurrence({
        occurrenceKey: '2026-07-01',
        startDate: '2026-07-01',
        sourceAttribution: 'Official site',
        datesVerified: false,
      })
    ).toMatch(/datesVerified/)
  })

  it('dedupes occurrence keys in a batch', () => {
    const { rows, skipped } = toOccurrenceUpsertRows({
      experienceId: 'exp-1',
      source: 'editorial',
      occurrences: [
        {
          occurrenceKey: '2026-07-01',
          startDate: '2026-07-01',
          sourceAttribution: 'Official site',
          datesVerified: true,
        },
        {
          occurrenceKey: '2026-07-01',
          startDate: '2026-07-01',
          sourceAttribution: 'Official site',
          datesVerified: true,
        },
      ],
    })
    expect(rows).toHaveLength(1)
    expect(skipped).toBe(1)
  })

  it('expires when end date is before today', () => {
    expect(
      occurrenceShouldExpire(
        { start_date: '2025-01-01', end_date: '2025-01-02', status: 'scheduled' },
        '2026-12-16'
      )
    ).toBe(true)
    expect(
      occurrenceShouldExpire(
        { start_date: '2027-01-01', end_date: null, status: 'scheduled' },
        '2026-12-16'
      )
    ).toBe(false)
  })
})
