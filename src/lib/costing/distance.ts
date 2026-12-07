import { KM_PER_MILE } from '@/lib/costing/fuel'

const EARTH_RADIUS_KM = 6371

export interface LatLng {
  lat: number
  lng: number
}

/** Straight-line distance in miles. Not a road distance. */
export function straightLineMiles(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  const km = 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
  return km / KM_PER_MILE
}

/**
 * UK roads are rarely straight. Scale the line by 1.3 for a typical road distance.
 * It is an estimate and is always labelled as one.
 */
export const ROAD_FACTOR = 1.3

export interface RoadEstimate {
  straightMiles: number
  /** One way. */
  roadMiles: number
  /** Typical driving time one way. Slower average on short local trips, faster on long motorway ones. */
  driveMinutesOneWay: number
  label: string
}

/** Average speed assumption in mph. An estimate, shown as one. */
export function averageMph(roadMiles: number): number {
  if (roadMiles <= 30) return 30
  if (roadMiles <= 100) return 40
  return 50
}

export function estimateRoad(from: LatLng, to: LatLng): RoadEstimate {
  const straightMiles = straightLineMiles(from, to)
  const roadMiles = straightMiles * ROAD_FACTOR
  const driveMinutesOneWay = Math.round((roadMiles / averageMph(roadMiles)) * 60)
  return {
    straightMiles,
    roadMiles,
    driveMinutesOneWay,
    label: 'Estimated road distance. Check your route before you set off.',
  }
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`
}
