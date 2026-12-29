import { describe, expect, it } from 'vitest'
import {
  eventDateSpan,
  itineraryDatePatch,
  planDatesAfterIncludingEvents,
  planDatesFromBoard,
  plannedDateWhenAddedToTrip,
  suggestedPlanDates,
} from '@/lib/trip-event-dates'

const fringe = { event_start_date: '2027-08-06', event_end_date: '2027-08-30' }
const hatFair = { event_start_date: '2027-07-03', event_end_date: '2027-07-04' }
const boomtown = { event_start_date: '2027-08-11', event_end_date: '2027-08-15' }
const zoo = { event_start_date: null, event_end_date: null }

describe('plannedDateWhenAddedToTrip', () => {
  it('uses the event start day', () => {
    expect(plannedDateWhenAddedToTrip(hatFair)).toBe('2027-07-03')
    expect(plannedDateWhenAddedToTrip(zoo)).toBeNull()
  })
})

describe('eventDateSpan', () => {
  it('covers every dated event on the board', () => {
    expect(eventDateSpan([zoo, hatFair, boomtown])).toEqual({
      start: '2027-07-03',
      end: '2027-08-15',
    })
  })
})

describe('planDatesFromBoard', () => {
  it('keeps dates already set on the board', () => {
    expect(
      planDatesFromBoard({
        boardStart: '2027-06-17',
        boardEnd: '2027-06-20',
        items: [hatFair],
      })
    ).toEqual({ start: '2027-06-17', end: '2027-06-20' })
  })

  it('uses a single event run, even when it lasts more than a short trip', () => {
    expect(planDatesFromBoard({ items: [fringe, zoo] })).toEqual({
      start: '2027-08-06',
      end: '2027-08-30',
    })
  })

  it('sets a short trip when several events sit close together', () => {
    expect(
      planDatesFromBoard({
        items: [
          { event_start_date: '2027-08-11', event_end_date: '2027-08-15' },
          { event_start_date: '2027-08-14', event_end_date: '2027-08-16' },
        ],
      })
    ).toEqual({ start: '2027-08-11', end: '2027-08-16' })
  })

  it('leaves a long festival list undated so the plan is not stretched across months', () => {
    expect(planDatesFromBoard({ items: [hatFair, boomtown, fringe] })).toBeNull()
  })
})

describe('planDatesAfterIncludingEvents', () => {
  it('dates an empty plan from a compact event', () => {
    expect(planDatesAfterIncludingEvents({ start_date: null, end_date: null }, [hatFair, zoo])).toEqual({
      start: '2027-07-03',
      end: '2027-07-04',
    })
  })

  it('grows a short trip to include a nearby event', () => {
    expect(
      planDatesAfterIncludingEvents(
        { start_date: '2027-07-02', end_date: '2027-07-03' },
        [hatFair]
      )
    ).toEqual({ start: '2027-07-02', end: '2027-07-04' })
  })

  it('keeps the trip dates when an event is months away', () => {
    expect(
      planDatesAfterIncludingEvents(
        { start_date: '2027-06-12', end_date: '2027-06-15' },
        [boomtown]
      )
    ).toEqual({ start: '2027-06-12', end: '2027-06-15' })
  })
})

describe('itineraryDatePatch', () => {
  it('returns null when the plan already covers the events', () => {
    expect(
      itineraryDatePatch({ start_date: '2027-07-03', end_date: '2027-07-04' }, [hatFair])
    ).toBeNull()
  })
})

describe('suggestedPlanDates', () => {
  it('offers the event span when the plan has no dates yet', () => {
    expect(suggestedPlanDates({ start_date: null, end_date: null }, [hatFair, boomtown])).toEqual({
      start: '2027-07-03',
      end: '2027-08-15',
    })
  })

  it('does not override dates the plan already has', () => {
    expect(suggestedPlanDates({ start_date: '2027-07-01', end_date: null }, [hatFair])).toBeNull()
  })
})
