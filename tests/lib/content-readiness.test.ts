import { describe, expect, it } from 'vitest'
import {
  assessContentReadiness,
  readinessLabel,
} from '@/lib/experiences/content-readiness'

const base = {
  name: 'Coastal walk',
  category: 'day_out',
  city: 'Lyme Regis',
  region: 'Dorset',
  country: 'United Kingdom',
  latitude: 50.7,
  longitude: -2.9,
  official_url: 'https://example.com',
  normalized_official_url: 'https://example.com',
  official_url_checked_at: '2026-12-16T10:00:00.000Z',
  official_url_check_status: 'ok',
  official_url_override: false,
  source_verification: 'Checked official site Dec 2026',
  schedule_type: 'permanent',
  experience_type: 'place',
  price_status: 'unknown',
  price_verified_at: '2026-12-16T10:00:00.000Z',
  hasLicensedMedia: true,
}

describe('assessContentReadiness', () => {
  it('marks a complete permanent place ready', () => {
    const result = assessContentReadiness(base)
    expect(result.ready).toBe(true)
    expect(result.blockers).toEqual([])
    expect(readinessLabel(result)).toMatch(/Ready/)
  })

  it('allows unknown price when verified', () => {
    const result = assessContentReadiness({
      ...base,
      price_status: 'unknown',
      adult_ticket_pence: null,
      price_verified_at: '2026-12-16T10:00:00.000Z',
    })
    expect(result.ready).toBe(true)
    expect(result.blockers).toEqual([])
  })

  it('blocks publish without official URL check', () => {
    const result = assessContentReadiness({
      ...base,
      official_url_checked_at: null,
      official_url_check_status: null,
    })
    expect(result.ready).toBe(false)
    expect(result.blockers.some((b) => /official URL/i.test(b))).toBe(true)
  })

  it('allows override when URL check failed', () => {
    const result = assessContentReadiness({
      ...base,
      official_url_check_status: 'unreachable',
      official_url_override: true,
    })
    expect(result.ready).toBe(true)
  })

  it('requires date verification for fixed events', () => {
    const result = assessContentReadiness({
      ...base,
      experience_type: 'event',
      schedule_type: 'fixed',
      start_date: '2026-07-01',
      dates_verified_at: null,
    })
    expect(result.ready).toBe(false)
    expect(result.blockers.some((b) => /dates/i.test(b))).toBe(true)
  })

  it('warns without licensed media but still ready if mandatory ok', () => {
    const result = assessContentReadiness({
      ...base,
      hasLicensedMedia: false,
    })
    expect(result.ready).toBe(true)
    expect(result.warnings.some((w) => /licensed image/i.test(w))).toBe(true)
  })
})
