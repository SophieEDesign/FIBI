import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

let params = new URLSearchParams()
vi.mock('next/navigation', () => ({
  useSearchParams: () => params,
  useRouter: () => ({ push() {}, replace() {}, refresh() {} }),
  usePathname: () => '/app/calendar',
}))
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
    createElement('a', { href, ...rest }, children as never),
}))

import CalendarView from '@/components/CalendarView'
import AddFromSavedModal from '@/components/CalendarView/AddFromSavedModal'

const user = { id: 'u1' } as never
const trip = { id: 't1', user_id: 'u1', name: 'Lisbon', start_date: '2026-06-12', end_date: '2026-06-15', published_at: '2026-01-01', public_slug: 'lisbon', created_at: '2026-01-01' } as never
const other = { id: 't2', user_id: 'u1', name: 'Porto', start_date: null, end_date: null, created_at: '2026-01-01' } as never
const item = (id: string, o: object = {}) => ({ id, user_id: 'u1', title: `Place ${id}`, url: 'https://x.com', created_at: '2026-01-01', itinerary_id: 't1', trip_position: 0, latitude: 38.7, longitude: -9.1, ...o }) as never

describe('Plans page', () => {
  it('renders empty states, card details, route link and saved picker', () => {
    const r = (it: never[], items: never[]) => renderToStaticMarkup(createElement(CalendarView, { user, initialItineraries: it, initialItems: items }))
    const empty = r([], [])
    expect(empty).toContain('Start with somewhere you love.')
    expect(empty).not.toContain('No trips yet')
    expect(empty).not.toContain('No saved places yet')
    expect(r([], [item('a')])).toContain('Or start from a ready-made board')
    const landing = r([trip], [item('a')])
    expect(landing).toContain('12 Jun – 15 Jun 2026')
    expect(landing).toContain('Public')
    params = new URLSearchParams('itinerary_id=t1')
    const open = r([trip], [item('a'), item('b', { latitude: 38.8, trip_position: 1 })])
    expect(open).toContain('Open route in Google Maps')
    expect(open).toContain('Add from saved')
    expect(open).toContain('Share</button>')
    const emptyTrip = r([trip], [])
    expect(emptyTrip).toContain('Add from saved')
    expect(emptyTrip).not.toContain('Open route in Google Maps')
    const modal = renderToStaticMarkup(createElement(AddFromSavedModal, { trip, userId: 'u1', itineraries: [trip, other], items: [item('a'), item('b', { itinerary_id: null }), item('c', { itinerary_id: 't2' }), item('d', { user_id: 'u2', itinerary_id: 't2' })], onConfirm: async () => {}, onClose: () => {} }))
    expect(modal).toContain('Place b')
    expect(modal).toContain('On Porto')
    expect(modal).not.toContain('Place a')
    expect(modal).not.toContain('Place d')
    expect(modal).not.toContain('checked')
  })
})
