import { priceSavedItem } from '@/lib/costing/saved-filter'
import type { StoredScenarioLike } from '@/lib/costing/saved-item'
import type { TripExpenseLine } from '@/lib/costing/trip-expenses'
import { tripTotal, type TripPlace, type TripTotal } from '@/lib/costing/trip-total'
import type { TravelProfile } from '@/lib/travel-profile'
import type { SavedItem } from '@/types/database'

/** The total for one trip, from its saved places and optional trip-level lines. */
export function totalForTrip(
  places: SavedItem[],
  profile: TravelProfile | null,
  scenarios: Record<string, StoredScenarioLike>,
  expenses: TripExpenseLine[] = []
): TripTotal {
  const tripPlaces: TripPlace[] = places.map((item) => {
    const price = priceSavedItem(item, profile, scenarios[item.id] ?? null, null)
    return {
      id: item.id,
      title: item.title || item.place_name || null,
      estimate: price.estimate,
      nights: price.nights,
      day: item.planned_date ? item.planned_date.slice(0, 10) : null,
    }
  })
  const travelLegKeys =
    places.length >= 2
      ? places.slice(0, -1).map((from, i) => `${from.id}:${places[i + 1].id}`)
      : []
  return tripTotal(tripPlaces, { expenses, travelLegKeys })
}
