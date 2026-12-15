/**
 * Deterministic day ordering for saved places.
 * AI may propose alternatives later; prices stay outside this helper.
 */

export interface SuggestablePlace {
  id: string
  title?: string | null
  latitude?: number | null
  longitude?: number | null
  planned_date?: string | null
}

export interface SuggestedDay {
  dayIndex: number
  label: string
  placeIds: string[]
}

function haversineMiles(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const R = 3958.8
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Nearest-neighbour order from the westernmost / southernmost start, then chunk into days. */
export function suggestDayPlan(
  places: SuggestablePlace[],
  opts?: { placesPerDay?: number }
): SuggestedDay[] {
  const perDay = Math.max(1, opts?.placesPerDay ?? 3)
  const withCoords = places.filter(
    (p) =>
      p.latitude != null &&
      p.longitude != null &&
      Number.isFinite(Number(p.latitude)) &&
      Number.isFinite(Number(p.longitude))
  )
  const without = places.filter((p) => !withCoords.includes(p))

  const remaining = withCoords.map((p) => ({
    id: p.id,
    lat: Number(p.latitude),
    lng: Number(p.longitude),
  }))

  const ordered: string[] = []
  if (remaining.length > 0) {
    remaining.sort((a, b) => a.lng - b.lng || a.lat - b.lat)
    let current = remaining.shift()!
    ordered.push(current.id)
    while (remaining.length > 0) {
      let bestIdx = 0
      let bestDist = Infinity
      for (let i = 0; i < remaining.length; i++) {
        const d = haversineMiles(current, remaining[i])
        if (d < bestDist) {
          bestDist = d
          bestIdx = i
        }
      }
      current = remaining.splice(bestIdx, 1)[0]
      ordered.push(current.id)
    }
  }

  for (const p of without) ordered.push(p.id)

  const days: SuggestedDay[] = []
  for (let i = 0; i < ordered.length; i += perDay) {
    const chunk = ordered.slice(i, i + perDay)
    const dayIndex = days.length + 1
    days.push({
      dayIndex,
      label: `Day ${dayIndex}`,
      placeIds: chunk,
    })
  }
  return days
}
