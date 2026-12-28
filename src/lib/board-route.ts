import { hasFiniteCoords } from '@/lib/board-place-coords'
import { straightLineMiles, type LatLng } from '@/lib/costing/distance'

export const BOARD_ROUTE_MAX_STOPS = 10

/** Widest gap between any two stops on an undated board. */
const MAX_SPAN_MILES = 80
/** Longest single leg on an undated board. */
const MAX_LEG_MILES = 50
/** Dated trips can cover more ground. */
const MAX_DATED_SPAN_MILES = 200

type RoutePlace = {
  latitude: number | null
  longitude: number | null
  category?: string | null
}

export type BoardRoutePlan<T> = {
  /** Places in the order the list should show them. */
  items: T[]
  /** Mapped places. In route order when `isRoute` is true. */
  stops: T[]
  isRoute: boolean
  reordered: boolean
}

function point(place: RoutePlace): LatLng {
  return { lat: Number(place.latitude), lng: Number(place.longitude) }
}

function isEvent(place: RoutePlace): boolean {
  const category = place.category?.trim().toLowerCase() || ''
  return category.includes('festival') || category.includes('event')
}

function pathLength(order: number[], d: number[][]): number {
  let total = 0
  for (let i = 1; i < order.length; i++) total += d[order[i - 1]][order[i]]
  return total
}

/** Shortest open path through the stops: nearest neighbour from each start, then 2-opt. */
function shortestOrder(d: number[][]): number[] {
  const n = d.length
  let best: number[] = []
  let bestLength = Infinity

  for (let start = 0; start < n; start++) {
    const order = [start]
    const left = new Set(d.map((_, i) => i))
    left.delete(start)
    while (left.size > 0) {
      const last = order[order.length - 1]
      let next = -1
      for (const i of left) {
        if (next < 0 || d[last][i] < d[last][next]) next = i
      }
      order.push(next)
      left.delete(next)
    }

    let length = pathLength(order, d)
    let improved = true
    while (improved) {
      improved = false
      for (let i = 0; i < n - 1; i++) {
        for (let j = i + 1; j < n; j++) {
          const candidate = [
            ...order.slice(0, i),
            ...order.slice(i, j + 1).reverse(),
            ...order.slice(j + 1),
          ]
          const candidateLength = pathLength(candidate, d)
          if (candidateLength < length - 1e-9) {
            order.splice(0, n, ...candidate)
            length = candidateLength
            improved = true
          }
        }
      }
    }

    if (length < bestLength - 1e-9) {
      best = order
      bestLength = length
    }
  }

  // Prefer the direction that starts nearer the top of the original list.
  return best[0] > best[n - 1] ? [...best].reverse() : best
}

/**
 * Decide whether a board reads as one trip. Collections that are spread out,
 * long, or mostly events stay as a plain map of pins.
 */
export function planBoardRoute<T extends RoutePlace>(
  items: T[],
  { dated = false }: { dated?: boolean } = {}
): BoardRoutePlan<T> {
  const stops = items.filter(hasFiniteCoords)
  const pins: BoardRoutePlan<T> = { items, stops, isRoute: false, reordered: false }

  if (stops.length < 2 || stops.length > BOARD_ROUTE_MAX_STOPS) return pins

  const points = stops.map(point)
  const d = points.map((a) => points.map((b) => straightLineMiles(a, b)))
  const span = Math.max(...d.flat())

  if (span === 0) return pins

  if (dated) {
    return span <= MAX_DATED_SPAN_MILES ? { ...pins, isRoute: true } : pins
  }

  if (span > MAX_SPAN_MILES) return pins
  if (stops.filter(isEvent).length * 2 >= stops.length) return pins

  const order = shortestOrder(d)
  for (let i = 1; i < order.length; i++) {
    if (d[order[i - 1]][order[i]] > MAX_LEG_MILES) return pins
  }

  const ordered = order.map((i) => stops[i])
  const unmapped = items.filter((item) => !hasFiniteCoords(item))
  return {
    items: [...ordered, ...unmapped],
    stops: ordered,
    isRoute: true,
    reordered: order.some((value, index) => value !== index),
  }
}
