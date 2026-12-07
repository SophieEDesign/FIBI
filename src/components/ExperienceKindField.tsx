'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

const KINDS = [
  { value: '', label: 'Not set' },
  { value: 'place', label: 'Place' },
  { value: 'attraction', label: 'Attraction' },
  { value: 'event', label: 'Event' },
  { value: 'festival', label: 'Festival' },
  { value: 'concert', label: 'Concert' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'sport', label: 'Sport' },
  { value: 'accommodation', label: 'Stay' },
  { value: 'destination', label: 'Destination' },
  { value: 'other', label: 'Other' },
] as const

export default function ExperienceKindField({
  itemId,
  initialKind,
}: {
  itemId: string
  initialKind?: string | null
}) {
  const [kind, setKind] = useState(initialKind ?? '')
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    setKind(initialKind ?? '')
  }, [initialKind])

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
    </div>
  )
}
