import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAdminSupabase } from '@/lib/admin'
import { totalForTrip } from '@/lib/costing/trip-places'
import { tripTotalLabel, tripTotalNote } from '@/lib/costing/trip-total'
import type { CostEstimateInput } from '@/lib/costing/types'
import type { StoredScenarioLike } from '@/lib/costing/saved-item'
import type { SavedItem } from '@/types/database'

export const dynamic = 'force-dynamic'

/**
 * Drop journey fields so shared totals never encode the owner's home or vehicle.
 * Place tickets, parking, food, stay and extras still count.
 */
function stripJourney(inputs: CostEstimateInput | null): CostEstimateInput | null {
  if (!inputs) return null
  return {
    ...inputs,
    distanceMiles: null,
    routeSource: 'manual',
    imperialMpg: null,
    kwhPer100km: null,
    fuelPricePencePerLitre: null,
    electricityPricePencePerKwh: null,
  }
}

/**
 * GET /api/itinerary/share/[token]/costs
 * Public when the owner enabled share_costs_visible.
 * Returns trip totals from place cost scenarios only — never the owner's travel profile / home.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params
    if (!token) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 400 })
    }

    const supabase = await createClient()
    const { data: metaRows, error: metaError } = await supabase.rpc('get_shared_itinerary_meta', {
      share_token_param: token,
    })

    if (metaError || !metaRows?.length) {
      return NextResponse.json({ error: 'Share not found or revoked' }, { status: 404 })
    }

    const meta = metaRows[0] as { id: string; share_costs_visible?: boolean }
    if (!meta.share_costs_visible) {
      return NextResponse.json({ error: 'Costs are not shared for this trip' }, { status: 403 })
    }

    const { data: items, error: itemsError } = await supabase.rpc('get_shared_itinerary_items', {
      share_token_param: token,
    })
    if (itemsError) {
      console.error('[share-costs] items', itemsError)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }

    const places = (items || []) as SavedItem[]
    const itemIds = places.map((p) => p.id).filter(Boolean)
    const scenarios: Record<string, StoredScenarioLike> = {}

    if (itemIds.length > 0) {
      const admin = getAdminSupabase()
      const { data: rows, error: scenarioError } = await admin
        .from('cost_scenarios')
        .select('saved_item_id, inputs, updated_at')
        .in('saved_item_id', itemIds)
        .order('updated_at', { ascending: false })

      if (scenarioError) {
        console.error('[share-costs] scenarios', scenarioError)
      } else {
        for (const row of rows || []) {
          const id = row.saved_item_id as string | null
          if (!id || scenarios[id]) continue
          scenarios[id] = { inputs: stripJourney(row.inputs as CostEstimateInput | null) }
        }
      }
    }

    // Null profile on purpose: never expose the owner's home or vehicle to share viewers.
    const total = totalForTrip(places, null, scenarios)

    return NextResponse.json({
      label: tripTotalLabel(total),
      note: tripTotalNote(total),
      complete: total.complete,
      confidence: total.confidence,
      knownLowPence: total.knownLowPence,
      knownHighPence: total.knownHighPence,
      perPersonLowPence: total.perPersonLowPence,
      perPersonHighPence: total.perPersonHighPence,
      partySize: total.partySize,
      assumptions: [
        ...total.assumptions,
        'Journey costs from the owner’s home are not included on shared links.',
      ],
      unpricedCount: total.unpricedPlaceIds.length,
    })
  } catch (err) {
    console.error('[share-costs GET]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
