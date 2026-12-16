import { describe, expect, it } from 'vitest'
import { removePlaceFromTrip } from '@/lib/trip-place-writes'
import type { SavedItem } from '@/types/database'

function item(partial: Partial<SavedItem> & { id: string }): SavedItem {
  return {
    user_id: 'u1',
    url: 'https://example.com',
    title: 'Place',
    created_at: '2026-01-01T00:00:00Z',
    planned_date: '2026-06-01',
    itinerary_id: 'trip1',
    trip_position: 0,
    ...partial,
  } as SavedItem
}

function mockSupabase(updates: { id: string; payload: Record<string, unknown> }[]) {
  return {
    from: () => ({
      update: (payload: Record<string, unknown>) => ({
        eq: async (col: string, id: string) => {
          expect(col).toBe('id')
          updates.push({ id, payload })
          return { error: null }
        },
      }),
    }),
  }
}

describe('removePlaceFromTrip', () => {
  it('clears trip fields on the place', async () => {
    const updates: { id: string; payload: Record<string, unknown> }[] = []
    const supabase = mockSupabase(updates) as any

    const { error } = await removePlaceFromTrip({ supabase, itemId: 'a' })

    expect(error).toBeNull()
    expect(updates).toEqual([
      {
        id: 'a',
        payload: { itinerary_id: null, trip_position: null, planned_date: null },
      },
    ])
  })

  it('renumbers remaining places when provided', async () => {
    const updates: { id: string; payload: Record<string, unknown> }[] = []
    const supabase = mockSupabase(updates) as any
    const remaining = [item({ id: 'b', trip_position: 1 }), item({ id: 'c', trip_position: 2 })]

    const { error } = await removePlaceFromTrip({
      supabase,
      itemId: 'a',
      remainingOrdered: remaining,
    })

    expect(error).toBeNull()
    expect(updates[0]).toEqual({
      id: 'a',
      payload: { itinerary_id: null, trip_position: null, planned_date: null },
    })
    expect(updates.slice(1)).toEqual([
      { id: 'b', payload: { trip_position: 0 } },
      { id: 'c', payload: { trip_position: 1 } },
    ])
  })

  it('returns an error when the update fails', async () => {
    const supabase = {
      from: () => ({
        update: () => ({
          eq: async () => ({ error: { message: 'nope' } }),
        }),
      }),
    } as any

    const { error } = await removePlaceFromTrip({ supabase, itemId: 'a' })
    expect(error?.message).toBe('nope')
  })
})
