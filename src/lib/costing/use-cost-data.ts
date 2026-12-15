'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { CostEstimateInput } from '@/lib/costing/types'
import type { StoredScenarioLike } from '@/lib/costing/saved-item'
import type { TravelProfile } from '@/lib/travel-profile'

/**
 * The travel profile and saved estimates for the signed-in person.
 * Both are optional. Without them nothing is guessed: experiences simply say "Estimate my visit".
 */
export function useCostData(userId: string | null | undefined) {
  const [profile, setProfile] = useState<TravelProfile | null>(null)
  const [profileChecked, setProfileChecked] = useState(false)
  const [scenarios, setScenarios] = useState<Record<string, StoredScenarioLike>>({})

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    ;(async () => {
      try {
        const response = await fetch('/api/travel-profile')
        if (response.ok && !cancelled) {
          setProfile(((await response.json()).profile as TravelProfile | null) ?? null)
        }
      } catch {
        if (!cancelled) setProfile(null)
      }
      if (!cancelled) setProfileChecked(true)

      try {
        const supabase = createClient()
        const { data, error } = await supabase
          .from('cost_scenarios')
          .select('saved_item_id, inputs, created_at')
          .not('saved_item_id', 'is', null)
          .order('created_at', { ascending: false })
        if (error || !data || cancelled) return
        const latest: Record<string, StoredScenarioLike> = {}
        for (const row of data) {
          if (row.saved_item_id && !latest[row.saved_item_id]) latest[row.saved_item_id] = { inputs: row.inputs }
        }
        setScenarios(latest)
      } catch {
        // Saved estimates need the costing migration. Without it everything starts from the profile.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [userId])

  function upsertScenario(savedItemId: string, inputs: CostEstimateInput) {
    setScenarios((previous) => ({ ...previous, [savedItemId]: { inputs } }))
  }

  return { profile, profileChecked, scenarios, upsertScenario }
}
