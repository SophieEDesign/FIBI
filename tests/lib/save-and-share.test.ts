import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CATALOGUE } from '@/lib/discover/catalogue'
import { saveCatalogueItem } from '@/lib/discover/save'
import { CATEGORY_LABELS, type CatalogueItem, type ExperienceCategory } from '@/lib/discover/types'
import { addGuestSave, getGuestSaves, mergeGuestSavesToAccount, setGuestPendingBoard } from '@/lib/guest-saves'
import { ensureShareLink } from '@/lib/itinerary-share-link'
import { jsonLdHtml } from '@/lib/json-ld'
import { savedExperienceKind } from '@/lib/saved-items/experience-kind'
import { stubBrowser } from '../mocks/browser'
import { createFakeSupabase } from '../mocks/fake-supabase'

const stay: CatalogueItem = { ...CATALOGUE[0], category: 'places_to_stay', experienceId: 'exp-stay' }

describe('saving stays', () => {
  let db: ReturnType<typeof createFakeSupabase>

  beforeEach(() => {
    stubBrowser()
    vi.stubGlobal('localStorage', window.localStorage)
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
    db = createFakeSupabase()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('maps every catalogue category to an allowed saved kind', () => {
    for (const category of Object.keys(CATEGORY_LABELS) as ExperienceCategory[]) {
      expect(savedExperienceKind(category)).not.toBeNull()
    }
    expect(savedExperienceKind('places_to_stay')).toBe('accommodation')
    expect(savedExperienceKind('unknown')).toBeNull()
  })

  it('saves a catalogue stay for signed-in people', async () => {
    db.client.auth.getUser = async () => ({ data: { user: { id: 'u1' } } })
    const outcome = await saveCatalogueItem(db.client, stay)
    expect(outcome.kind).toBe('saved')
    expect(db.table('saved_items')[0].experience_kind).toBe('accommodation')
  })

  it('merges guest stays saved before the fix', async () => {
    addGuestSave({
      url: 'https://example.com', platform: 'Web', title: 'Inn', description: null, thumbnail_url: null,
      notes: null, location_country: null, location_city: null, place_name: null, place_id: null,
      latitude: null, longitude: null, formatted_address: null, category: 'Stay', experience_kind: 'places_to_stay',
    })
    await expect(mergeGuestSavesToAccount('u1', db.client)).resolves.toMatchObject({ merged: 1 })
    expect(db.table('saved_items')[0].experience_kind).toBe('accommodation')
    expect(getGuestSaves()).toHaveLength(0)
  })

  it('does not leave an empty board behind when a merge fails', async () => {
    db.client.auth.getUser = async () => ({ data: { user: null } })
    await expect(saveCatalogueItem(db.client, stay)).resolves.toEqual({ kind: 'guest' })
    setGuestPendingBoard({ name: 'Weekend', saveIds: getGuestSaves().map((s) => s.id) })
    db.failingInserts.add('saved_items')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const result = await mergeGuestSavesToAccount('u1', db.client)
    expect(result.error).toBeTruthy()
    expect(db.table('itineraries')).toHaveLength(0)
    expect(getGuestSaves()).toHaveLength(1)
  })
})

describe('ensureShareLink', () => {
  const share = (share_type: string) =>
    createFakeSupabase({ itinerary_shares: [{ id: 's1', itinerary_id: 't1', share_token: 'old', share_type, revoked_at: null }] })

  it('reuses a link of the same type', async () => {
    const db = share('copy')
    await expect(ensureShareLink(db.client, 't1', 'copy')).resolves.toEqual({ token: 'old' })
  })

  it('issues a new token when a copy link becomes a collaborate link', async () => {
    const db = share('copy')
    const link = await ensureShareLink(db.client, 't1', 'collaborate')
    expect(link?.token).toHaveLength(64)
    expect(db.table('itinerary_shares')).toEqual([expect.objectContaining({ share_token: link?.token, share_type: 'collaborate' })])
  })

  it('creates a first link', async () => {
    const db = createFakeSupabase()
    const link = await ensureShareLink(db.client, 't1', 'copy')
    expect(db.table('itinerary_shares')[0].share_token).toBe(link?.token)
  })
})

describe('jsonLdHtml', () => {
  it('escapes angle brackets', () => {
    const { __html } = jsonLdHtml({ name: '<b>' })
    expect(__html).not.toContain('<')
    expect(JSON.parse(__html)).toEqual({ name: '<b>' })
  })
})
