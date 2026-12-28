import { readFileSync } from 'fs'
import { describe, expect, it } from 'vitest'
import type { AdminPersonRow } from '@/lib/admin-metrics'
import { isFollowUpDue, matchesPeopleView, normaliseTag, parsePeopleView, PEOPLE_VIEWS, ukToday, type PeopleView } from '@/lib/admin-people-views'
import { mailingListCampaignFor, segmentCampaignFor } from '@/lib/segment-campaign'

const NOW = Date.parse('2026-06-30T12:00:00Z')

function person(extra: Partial<AdminPersonRow> = {}): AdminPersonRow {
  return {
    id: 'p1',
    email: 'a@x.co',
    email_confirmed_at: '2026-01-01T00:00:00Z',
    created_at: '2026-01-01T00:00:00Z',
    last_login_at: '2026-05-01T00:00:00Z',
    last_activity_at: null,
    places_count: 2,
    trips_count: 1,
    marketing_opt_in: false,
    state: 'dormant',
    tags: [],
    ...extra,
  } as AdminPersonRow
}

const views = (p: AdminPersonRow) => PEOPLE_VIEWS.map((v) => v.id).filter((v) => matchesPeopleView(p, v, NOW))

describe('People views', () => {
  it('matches lifecycle views', () => {
    expect(views(person({ state: 'awaiting_confirmation' }))).toEqual(['all', 'unconfirmed', 'not_opted_in'])
    expect(views(person({ state: 'confirmed_no_save' }))).toContain('confirmed_no_save')
    expect(views(person())).toEqual(['all', 'dormant', 'not_opted_in'])
  })

  it('uses the latest of login and activity for the last 7 days', () => {
    expect(matchesPeopleView(person({ last_activity_at: '2026-06-25T00:00:00Z' }), 'active_7d', NOW)).toBe(true)
    expect(matchesPeopleView(person({ last_login_at: '2026-06-29T00:00:00Z' }), 'active_7d', NOW)).toBe(true)
    expect(matchesPeopleView(person({ last_login_at: null }), 'active_7d', NOW)).toBe(false)
  })

  it('finds power users and creators', () => {
    expect(views(person({ places_count: 10 }))).toContain('power_users')
    expect(views(person({ trips_count: 3 }))).toContain('power_users')
    expect(views(person({ tags: ['creator'] }))).toContain('creators')
    expect(views(person({ has_approved_claim: true }))).toContain('creators')
  })

  it('separates recorded and unrecorded consent', () => {
    expect(views(person({ marketing_opt_in: true }))).toEqual(expect.arrayContaining(['opted_in', 'consent_unrecorded']))
    const recorded = views(person({ marketing_opt_in: true, marketing_opt_in_at: '2026-01-01T00:00:00Z' }))
    expect(recorded).toContain('opted_in')
    expect(recorded).not.toContain('consent_unrecorded')
  })

  it('has a matching filter in the migration for every view', () => {
    const sql = readFileSync('supabase/migrations/098_admin_people_views.sql', 'utf8')
    for (const { id } of PEOPLE_VIEWS) expect(sql).toContain(`'${id}'`)
    expect(parsePeopleView('nope')).toBe('all')
  })
})

describe('CRM helpers', () => {
  it('normalises tags', () => {
    expect(normaliseTag('  Beta Tester ')).toBe('beta-tester')
    expect(normaliseTag('<script>')).toBe('')
  })

  it('finds follow-ups due on the UK date', () => {
    expect(ukToday(new Date('2026-06-30T23:30:00Z'))).toBe('2026-07-01')
    expect(isFollowUpDue({ next_follow_up_on: '2026-06-30', status: 'contacted' }, '2026-06-30')).toBe(true)
    expect(isFollowUpDue({ next_follow_up_on: '2026-07-01', status: 'contacted' }, '2026-06-30')).toBe(false)
    expect(isFollowUpDue({ next_follow_up_on: '2026-06-01', status: 'declined' }, '2026-06-30')).toBe(false)
  })
})

describe('segment campaigns', () => {
  const filters = (view: PeopleView) => {
    const result = segmentCampaignFor({ view })
    return result.ok ? result.filters : null
  }

  it('maps supported views onto existing campaign filters', () => {
    expect(filters('all')).toEqual({ audience: 'accounts' })
    expect(filters('opted_in')).toEqual({ audience: 'accounts' })
    expect(filters('unconfirmed')).toEqual({ confirmed: false, audience: 'accounts' })
    expect(filters('confirmed_no_save')).toEqual({ confirmed: true, places_count_lt: 1, audience: 'accounts' })
    expect(filters('dormant')).toEqual({ confirmed: true, places_count_gt: 0, last_login_days_gt: 30, audience: 'accounts' })
    expect(mailingListCampaignFor('subscribed')).toMatchObject({ ok: true, filters: { audience: 'mailing_list' } })
    expect(mailingListCampaignFor('pending').ok).toBe(false)
  })

  it('blocks anything a campaign cannot match exactly', () => {
    for (const view of ['active_7d', 'power_users', 'creators', 'not_opted_in', 'consent_unrecorded'] as const) {
      expect(segmentCampaignFor({ view }).ok).toBe(false)
    }
    expect(segmentCampaignFor({ q: 'ann' }).ok).toBe(false)
    expect(segmentCampaignFor({ tag: 'press' }).ok).toBe(false)
    expect(segmentCampaignFor({ state: 'activated' }).ok).toBe(false)
    expect(segmentCampaignFor({ marketingOptIn: false }).ok).toBe(false)
  })
})
