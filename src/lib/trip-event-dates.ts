import { tripDayKeys } from '@/lib/trip-days'

/** Longest auto-set trip when several events sit on one board. */
export const COMPACT_PLAN_SPAN_DAYS = 21

export type EventDateFields = {
  event_start_date?: string | null
  event_end_date?: string | null
}

export type PlanDateSpan = {
  start: string
  end: string
}

/** YYYY-MM-DD, or null when the value is missing or not a calendar day. */
export function calendarDay(value: string | null | undefined): string | null {
  if (!value) return null
  const day = value.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null
}

export function eventStartDay(item: EventDateFields): string | null {
  return calendarDay(item.event_start_date)
}

export function eventEndDay(item: EventDateFields): string | null {
  const start = eventStartDay(item)
  const end = calendarDay(item.event_end_date)
  if (start && end && end < start) return start
  return end ?? start
}

/** Day to put on a plan when this place joins a trip. Events keep their own date. */
export function plannedDateWhenAddedToTrip(item: EventDateFields): string | null {
  return eventStartDay(item)
}

export function inclusiveDayCount(start: string, end: string): number {
  return tripDayKeys(start, end).length
}

/** Earliest start and latest end across dated events. */
export function eventDateSpan(items: EventDateFields[]): PlanDateSpan | null {
  let start: string | null = null
  let end: string | null = null
  for (const item of items) {
    const first = eventStartDay(item) ?? eventEndDay(item)
    const last = eventEndDay(item)
    if (!first || !last) continue
    if (!start || first < start) start = first
    if (!end || last > end) end = last
  }
  return start && end ? { start, end } : null
}

function datedEventCount(items: EventDateFields[]): number {
  return items.filter((item) => eventStartDay(item) || calendarDay(item.event_end_date)).length
}

function orderedSpan(start: string, end: string): PlanDateSpan {
  return end < start ? { start: end, end: start } : { start, end }
}

/**
 * Dates to put on a plan made from a board.
 * Board dates win. Otherwise use the events: one event keeps its full run,
 * and several events only set dates when they sit within a short trip.
 */
export function planDatesFromBoard(opts: {
  boardStart?: string | null
  boardEnd?: string | null
  items: EventDateFields[]
}): PlanDateSpan | null {
  const boardStart = calendarDay(opts.boardStart)
  const boardEnd = calendarDay(opts.boardEnd)
  if (boardStart || boardEnd) {
    return orderedSpan(boardStart ?? boardEnd!, boardEnd ?? boardStart!)
  }

  const span = eventDateSpan(opts.items)
  if (!span) return null
  if (datedEventCount(opts.items) === 1) return span
  if (inclusiveDayCount(span.start, span.end) <= COMPACT_PLAN_SPAN_DAYS) return span
  return null
}

/**
 * Dates after events are included on an existing plan.
 * Undated plans pick up a compact event span. Dated plans grow only while
 * the trip stays short enough to plan as one visit.
 */
export function planDatesAfterIncludingEvents(
  trip: { start_date?: string | null; end_date?: string | null },
  items: EventDateFields[]
): PlanDateSpan | null {
  const currentStart = calendarDay(trip.start_date)
  const currentEnd = calendarDay(trip.end_date)
  if (!currentStart && !currentEnd) {
    return planDatesFromBoard({ items })
  }

  const start = currentStart ?? currentEnd!
  const end = currentEnd ?? currentStart!
  const current = orderedSpan(start, end)
  const events = eventDateSpan(items)
  if (!events) return current

  const next = orderedSpan(
    events.start < current.start ? events.start : current.start,
    events.end > current.end ? events.end : current.end
  )
  if (inclusiveDayCount(next.start, next.end) <= COMPACT_PLAN_SPAN_DAYS) return next
  return current
}

/** Patch for itinerary dates, or null when nothing should change. */
export function itineraryDatePatch(
  trip: { start_date?: string | null; end_date?: string | null },
  items: EventDateFields[]
): { start_date: string; end_date: string } | null {
  const next = planDatesAfterIncludingEvents(trip, items)
  if (!next) return null
  const currentStart = calendarDay(trip.start_date)
  const currentEnd = calendarDay(trip.end_date) ?? currentStart
  if (currentStart === next.start && currentEnd === next.end) return null
  return { start_date: next.start, end_date: next.end }
}

/** Suggested dates for the trip date editor when the plan has none yet. */
export function suggestedPlanDates(
  trip: { start_date?: string | null; end_date?: string | null },
  items: EventDateFields[]
): PlanDateSpan | null {
  if (calendarDay(trip.start_date) || calendarDay(trip.end_date)) return null
  return eventDateSpan(items)
}
