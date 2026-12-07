'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

const KINDS = [
  { value: '', label: 'Not set' },
  { value: 'place', label: 'Place' },
  { value: 'day_out', label: 'Day out' },
  { value: 'attraction', label: 'Attraction' },
  { value: 'activity', label: 'Activity' },
  { value: 'weekend_break', label: 'Weekend break' },
  { value: 'holiday', label: 'Holiday' },
  { value: 'experience', label: 'Experience' },
  { value: 'event', label: 'Event' },
  { value: 'festival', label: 'Festival' },
  { value: 'concert', label: 'Concert' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'sport', label: 'Sport' },
  { value: 'accommodation', label: 'Stay' },
  { value: 'destination', label: 'Destination' },
  { value: 'other', label: 'Other' },
] as const

const SCHEDULES = [
  { value: '', label: 'Not set' },
  { value: 'permanent', label: 'Open any day' },
  { value: 'recurring', label: 'Happens regularly' },
  { value: 'fixed', label: 'On set dates' },
] as const

const fieldClass =
  'w-full px-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-sky-400 focus:border-transparent text-gray-900 bg-white'

export default function ExperienceKindField({
  itemId,
  initialKind,
  initialScheduleType,
  initialStartDate,
  initialEndDate,
  initialRecurrenceNote,
}: {
  itemId: string
  initialKind?: string | null
  initialScheduleType?: string | null
  initialStartDate?: string | null
  initialEndDate?: string | null
  initialRecurrenceNote?: string | null
}) {
  const [kind, setKind] = useState(initialKind ?? '')
  const [note, setNote] = useState<string | null>(null)
  const [scheduleType, setScheduleType] = useState(initialScheduleType ?? '')
  const [startDate, setStartDate] = useState(initialStartDate ?? '')
  const [endDate, setEndDate] = useState(initialEndDate ?? '')
  const [recurrence, setRecurrence] = useState(initialRecurrenceNote ?? '')
  const [scheduleNote, setScheduleNote] = useState<string | null>(null)

  useEffect(() => {
    setKind(initialKind ?? '')
  }, [initialKind])

  async function saveSchedule(next: {
    scheduleType: string
    startDate: string
    endDate: string
    recurrence: string
  }) {
    setScheduleNote(null)
    if (next.scheduleType === 'fixed' && next.startDate && next.endDate && next.endDate < next.startDate) {
      setScheduleNote('The end date comes before the start date.')
      return
    }
    const fixed = next.scheduleType === 'fixed'
    const recurring = next.scheduleType === 'recurring'
    const { error } = await createClient()
      .from('saved_items')
      .update({
        schedule_type: next.scheduleType || null,
        event_start_date: fixed && next.startDate ? next.startDate : null,
        event_end_date: fixed && next.endDate ? next.endDate : null,
        recurrence_note: recurring && next.recurrence.trim() ? next.recurrence.trim().slice(0, 200) : null,
      })
      .eq('id', itemId)
    if (error) setScheduleNote('The dates could not be saved yet.')
  }

  async function onChange(next: string) {
    setKind(next)
    setNote(null)
    const supabase = createClient()
    const { error } = await supabase
      .from('saved_items')
      .update({ experience_kind: next || null })
      .eq('id', itemId)
    if (error) {
      setNote('The experience type could not be saved yet.')
    }
  }

  return (
    <div>
      <label htmlFor="experience-kind" className="block text-sm font-medium text-gray-700 mb-2">
        Experience
      </label>
      <select
        id="experience-kind"
        value={kind}
        onChange={(event) => onChange(event.target.value)}
        className="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-sky-400 focus:border-transparent text-gray-900 bg-white"
      >
        {KINDS.map((option) => (
          <option key={option.value || 'unset'} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <p className="text-xs text-gray-500 mt-1">This sits beside the categories you already use.</p>
      {note ? <p className="text-xs text-red-700 mt-1">{note}</p> : null}

      <div className="mt-4">
        <label htmlFor="experience-schedule" className="block text-sm font-medium text-gray-700 mb-2">
          When is it on?
        </label>
        <select
          id="experience-schedule"
          value={scheduleType}
          onChange={(event) => {
            const value = event.target.value
            setScheduleType(value)
            void saveSchedule({ scheduleType: value, startDate, endDate, recurrence })
          }}
          className={fieldClass}
        >
          {SCHEDULES.map((option) => (
            <option key={option.value || 'unset'} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        {scheduleType === 'fixed' ? (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="event-start" className="block text-xs text-gray-500 mb-1">Starts</label>
              <input
                id="event-start"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                onBlur={() => saveSchedule({ scheduleType, startDate, endDate, recurrence })}
                className={fieldClass}
              />
            </div>
            <div>
              <label htmlFor="event-end" className="block text-xs text-gray-500 mb-1">Ends (if more than a day)</label>
              <input
                id="event-end"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(event) => setEndDate(event.target.value)}
                onBlur={() => saveSchedule({ scheduleType, startDate, endDate, recurrence })}
                className={fieldClass}
              />
            </div>
          </div>
        ) : null}

        {scheduleType === 'recurring' ? (
          <div className="mt-2">
            <label htmlFor="event-recurrence" className="block text-xs text-gray-500 mb-1">How often?</label>
            <input
              id="event-recurrence"
              value={recurrence}
              maxLength={200}
              placeholder="Every Saturday, or late August each year"
              onChange={(event) => setRecurrence(event.target.value)}
              onBlur={() => saveSchedule({ scheduleType, startDate, endDate, recurrence })}
              className={fieldClass}
            />
          </div>
        ) : null}
        {scheduleNote ? <p className="text-xs text-red-700 mt-1">{scheduleNote}</p> : null}
      </div>
    </div>
  )
}
