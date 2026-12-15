'use client'

import { useEffect, useState } from 'react'
import CostCalculator from '@/components/CostCalculator'
import { toRequestBody } from '@/lib/costing/form'
import { seedForSavedItem, type SavedItemCostSource } from '@/lib/costing/saved-item'
import type { CostEstimate, CostEstimateInput } from '@/lib/costing/types'
import { fetchCanonicalBaselineForSavedItem } from '@/lib/experiences/repository'
import { createClient } from '@/lib/supabase/client'
import type { TravelProfile } from '@/lib/travel-profile'

interface Loaded {
  initial: CostEstimateInput
  basis: string
}

/**
 * "Estimate my visit" for an experience you have saved.
 * Starts from your last saved estimate if there is one.
 * Otherwise combines any linked canonical directory pricing with your own private travel profile.
 * Every number can be changed, and nothing unknown is counted as free.
 */
export default function SavedItemCostPanel({
  itemId,
  title,
  source,
  onSaved,
}: {
  itemId: string
  title: string
  source: SavedItemCostSource
  /** Called after a successful save so the host can refresh trip totals without leaving the page. */
  onSaved?: (input: CostEstimateInput) => void
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      const supabase = createClient()
      let profile: TravelProfile | null = null
      try {
        const response = await fetch('/api/travel-profile')
        if (response.ok) profile = ((await response.json()).profile as TravelProfile | null) ?? null
      } catch {
        // No profile still allows a manual estimate.
      }

      let saved: CostEstimateInput | null = null
      try {
        const { data, error } = await supabase
          .from('cost_scenarios')
          .select('inputs')
          .eq('saved_item_id', itemId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (!error && data?.inputs && typeof data.inputs === 'object') saved = data.inputs as CostEstimateInput
      } catch {
        // Saved estimates need the costing migration. Without it we start from the profile.
      }

      if (cancelled) return
      if (saved) {
        setLoaded({ initial: saved, basis: 'Your last saved estimate for this place.' })
        return
      }

      const canonicalBaseline =
        source.canonicalBaseline ??
        (source.experience_id
          ? await fetchCanonicalBaselineForSavedItem(
              supabase,
              source.experience_id,
              source.experience_occurrence_id ?? null
            )
          : null)

      if (cancelled) return
      const seed = seedForSavedItem({ ...source, canonicalBaseline }, profile)

      // Prefer a live road distance when Google Routes is enabled and we have both ends.
      if (
        profile?.originLatitude != null &&
        profile.originLongitude != null &&
        source.latitude != null &&
        source.longitude != null
      ) {
        try {
          const routeResponse = await fetch('/api/routes/estimate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              origin: { lat: profile.originLatitude, lng: profile.originLongitude },
              destination: { lat: source.latitude, lng: source.longitude },
              originLabel: profile.originPostcode || profile.originTown,
            }),
          })
          if (routeResponse.ok) {
            const routeBody = await routeResponse.json()
            const oneWay = routeBody.route?.oneWayMiles
            if (routeBody.route?.source === 'google_routes' && typeof oneWay === 'number') {
              if (cancelled) return
              setLoaded({
                initial: {
                  ...seed.input,
                  distanceMiles: oneWay,
                  distanceIsReturn: false,
                  routeSource: 'google_routes',
                  fieldStatus: { ...seed.input.fieldStatus, travel: 'calculated' },
                },
                basis: `${seed.basis} Live road distance from Google Routes.`,
              })
              return
            }
          }
        } catch {
          // Keep the estimated road distance.
        }
      }

      if (cancelled) return
      setLoaded({ initial: seed.input, basis: seed.basis })
    }

    load()
    return () => {
      cancelled = true
    }
    // The source object is rebuilt on each render of the parent. Its values are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    itemId,
    source.latitude,
    source.longitude,
    source.experience_kind,
    source.experience_id,
    source.experience_occurrence_id,
  ])

  async function save(input: CostEstimateInput, _estimate: CostEstimate): Promise<string> {
    const response = await fetch('/api/costs/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...toRequestBody(input), savedItemId: itemId, save: true }),
    })
    const body = await response.json().catch(() => ({}))
    if (!response.ok) return typeof body.error === 'string' ? body.error : "That didn't work. Try again."
    if (body.scenarioId) {
      onSaved?.(input)
      return 'Saved with this place.'
    }
    return typeof body.warning === 'string' ? body.warning : 'The estimate is shown here. It is not saved yet.'
  }

  if (!loaded) {
    return (
      <section className="rounded-2xl border border-gray-200 bg-gray-50 p-4" aria-busy="true">
        <p className="text-sm text-gray-500">Getting your figures ready…</p>
      </section>
    )
  }

  return (
    <div id="cost" className="scroll-mt-20">
      <CostCalculator
        tone="app"
        title={title}
        initial={loaded.initial}
        basisNote={loaded.basis}
        onSave={save}
        saveLabel="Save this estimate"
      />
    </div>
  )
}
