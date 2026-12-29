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
import { TripSharePopover } from '@/components/CalendarView/TripSharePopover'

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

  it('shows the trip switcher, hero and numbered place cards', () => {
    params = new URLSearchParams('itinerary_id=t1')
    const html = renderToStaticMarkup(
      createElement(CalendarView, {
        user,
        initialItineraries: [other, trip],
        initialItems: [
          item('a', { liked: true, planned: true, trip_position: 1 }),
          item('b', { trip_position: 0, location_city: 'Lisbon' }),
        ],
      })
    )
    const allTrips = html.indexOf('All trips')
    expect(allTrips).toBeGreaterThan(-1)
    expect(allTrips).toBeLessThan(html.indexOf('Porto'))
    expect(html).toMatch(/aria-current="true"[^>]*><span[^>]*>Lisbon/)
    expect(html).toContain('Create a plan')
    expect(html).not.toContain('Switch trip')

    expect(html).toMatch(/<h1[^>]*>Lisbon<\/h1>/)
    expect(html).toContain('12 Jun – 15 Jun 2026')
    expect(html).toContain('2 places')
    expect(html).toContain('Invite someone')
    expect(html).toContain('More trip options')

    expect(html).toContain('aria-label="Places on this trip"')
    expect(html).toContain('aria-label="Trip details"')
    expect(html).toContain('See breakdown')
    expect(html).toContain('Trip notes')
    expect(html).toContain('Title A–Z')
    expect(html).toContain('<option value="location">Location</option>')

    expect(html).toContain('aria-label="Place 1"')
    expect(html).toContain('aria-label="Place 2"')
    expect(html).toContain('aria-label="Mark as liked"')
    expect(html).toContain('aria-label="Remove liked"')
    expect(html).toContain('Mark as planned')
    expect(html).toContain('<span>Planned</span>')
    expect(html).toContain('Add a photo')
  })

  it('shows event dates on places in a plan', () => {
    params = new URLSearchParams('itinerary_id=t1')
    const html = renderToStaticMarkup(
      createElement(CalendarView, {
        user,
        initialItineraries: [trip],
        initialItems: [
          item('fest', {
            title: 'Hat Fair',
            event_start_date: '2027-07-03',
            event_end_date: '2027-07-04',
          }),
        ],
      })
    )
    expect(html).toContain('Hat Fair')
    expect(html).toContain('3 Jul – 4 Jul 2027')
  })

  it('keeps owner-only controls from collaborators', () => {
    params = new URLSearchParams('itinerary_id=t1')
    const shared = { ...(trip as object), user_id: 'u2', notes: 'Private plans' } as never
    const html = renderToStaticMarkup(
      createElement(CalendarView, {
        user,
        initialItineraries: [shared],
        initialItems: [item('a', { user_id: 'u2' })],
      })
    )
    expect(html).toContain('12 Jun – 15 Jun 2026')
    expect(html).toContain('Comments')
    for (const hidden of ['Trip notes', 'Private plans', 'Invite someone', 'More trip options', 'Add a photo', 'Change trip dates']) {
      expect(html).not.toContain(hidden)
    }
  })

  it('renders both sections of the share options', () => {
    const props = {
      trip: { ...(trip as object), directory_status: 'approved' } as never,
      isOwner: true,
      open: true,
      onOpenChange: () => {},
      shareUrl: 'https://fibi.world/share/itinerary/abc',
      publishing: false,
      onCopyLink: () => {},
      onStopSharing: () => {},
      onTogglePublish: () => {},
      onOpenCollectionSettings: () => {},
    }
    const html = renderToStaticMarkup(createElement(TripSharePopover, props))
    for (const label of ['Shared link', 'Copy link', 'View shared trip', 'Stop sharing', 'Public board', 'Listed in Collections', 'Open public board', 'View Collections', 'Public collection settings']) {
      expect(html).toContain(label)
    }
    expect(html).toContain('href="/board/lisbon"')

    const unpublished = renderToStaticMarkup(createElement(TripSharePopover, { ...props, trip: other, shareUrl: null }))
    expect(unpublished).toContain('Copy link')
    expect(unpublished).toContain('Publish as a public board')
    expect(unpublished).not.toContain('Stop sharing')
    expect(unpublished).not.toContain('Open public board')
  })
})
