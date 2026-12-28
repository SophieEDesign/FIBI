import { calculateCost, splitParty } from '@/lib/costing/calculate'
import { isStayCostKind, seedForSavedItem } from '@/lib/costing/saved-item'
import { buildTravelLegs, type TripExpenseLine, type TripTravelLeg } from '@/lib/costing/trip-expenses'
import { tripTotal, type TripPlace, type TripTotal } from '@/lib/costing/trip-total'
import type { CostEstimateInput, CostLine, LineKey, PriceStatus, TransportMode } from '@/lib/costing/types'
import { DEFAULT_VEHICLE, TRAIN_PENCE_PER_MILE } from '@/lib/discover/afford'
import type { CanonicalExperienceCostBaseline } from '@/lib/experiences/mappers'
import type { TravelProfile } from '@/lib/travel-profile'
import type { SavedItem } from '@/types/database'

/**
 * A trip estimated by someone looking at a share or public board.
 * Nothing here is saved. Directory figures fill in first and the viewer's own figures win.
 */

export const VIEWER_TRIP_MAX_PLACES = 40
export const VIEWER_TRIP_MAX_PENCE = 10_000_000
export const DEFAULT_CHILD_AGE = 8

export const VIEWER_TRANSPORTS: { value: TransportMode; label: string }[] = [
  { value: 'car', label: 'Car' },
  { value: 'train', label: 'Train' },
  { value: 'coach', label: 'Coach' },
  { value: 'flight', label: 'Flight' },
  { value: 'ferry', label: 'Ferry' },
  { value: 'walk_or_local', label: 'Walking or local' },
]

export interface ViewerPlace {
  id: string
  title: string
  latitude: number | null
  longitude: number | null
  planned_date: string | null
  experience_kind: string | null
  experience_id: string | null
  experience_slug: string | null
}

export interface ViewerOrigin {
  label: string
  lat: number
  lng: number
}

export interface ViewerOptions {
  adults: number
  childAges: number[]
  transport: TransportMode
  /** Group total for the journey from home. Car and walking or local only. */
  travelGroupPence: number | null
  adultFarePence: number | null
  childFarePence: number | null
  parkingPence: number | null
  foodPencePerPersonPerDay: number | null
  stayPencePerNight: number | null
  /** Per-place prices by place id. */
  places: Record<string, { adultPence: number | null; childPence: number | null }>
  /** Group totals for journeys between places, by fromId:toId. */
  legs: Record<string, number>
}

export interface ViewerPlaceRow {
  id: string
  title: string
  /** What one adult pays, after any directory figure or viewer price. */
  adultPence: number | null
  childPence: number | null
  fromDirectory: boolean
  /** Stay places have no admission. */
  isStay: boolean
  needsChildPrice: boolean
  group: { lowPence: number; highPence: number } | null
  extras: { lowPence: number; highPence: number } | null
}

export interface ViewerTrip {
  total: TripTotal
  places: ViewerPlaceRow[]
  legs: TripTravelLeg[]
  /** Figures in use when the viewer has not typed their own. */
  defaults: {
    travelGroup: { lowPence: number; highPence: number } | null
    adultFarePence: number | null
    childFarePence: number | null
    parkingPence: number | null
    foodPencePerPersonPerDay: number | null
    stayPencePerNight: number | null
  }
  hasStay: boolean
  usesAgeRules: boolean
  assumptions: string[]
}

export function defaultViewerOptions(adults = 2, childAges: number[] = []): ViewerOptions {
  return {
    adults,
    childAges,
    transport: 'car',
    travelGroupPence: null,
    adultFarePence: null,
    childFarePence: null,
    parkingPence: null,
    foodPencePerPersonPerDay: null,
    stayPencePerNight: null,
    places: {},
    legs: {},
  }
}

function text(value: unknown, max = 200): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null
}

function coord(value: unknown, limit: number): number | null {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) && Math.abs(n) <= limit ? n : null
}

/** Keep only the fields the estimate needs, with unique ids. */
export function toViewerPlaces(raw: unknown[]): ViewerPlace[] {
  const seen = new Set<string>()
  return raw.slice(0, VIEWER_TRIP_MAX_PLACES).map((entry, index) => {
    const p = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>
    let id = text(p.id, 100) ?? `viewer-${index}`
    if (seen.has(id)) id = `${id}-${index}`
    seen.add(id)
    const lat = coord(p.latitude, 90)
    const lng = coord(p.longitude, 180)
    const located = lat != null && lng != null
    return {
      id,
      title: text(p.title) || text(p.place_name) || 'Untitled place',
      latitude: located ? lat : null,
      longitude: located ? lng : null,
      planned_date: text(p.planned_date, 40),
      experience_kind: text(p.experience_kind, 60),
      experience_id: text(p.experience_id, 100),
      experience_slug: text(p.experience_slug, 200),
    }
  })
}

export function viewerProfile(origin: ViewerOrigin, options: ViewerOptions): TravelProfile {
  return {
    id: 'viewer-ephemeral',
    label: 'Viewer',
    isDefault: true,
    originPostcode: origin.label,
    originTown: null,
    originCountry: 'GB',
    originLatitude: origin.lat,
    originLongitude: origin.lng,
    currency: 'GBP',
    adults: options.adults,
    childAges: options.childAges,
    transportPreference: options.transport === 'car' ? 'car' : options.transport === 'train' ? 'train' : 'other',
    preferredAirports: [],
    preferredStations: [],
    preferredPorts: [],
    vehicleFuelType: 'petrol',
    vehicleMpg: null,
    vehicleKwhPer100km: null,
    fuelPricePencePerLitre: null,
    electricityPricePencePerKwh: null,
    vehicleCount: 1,
    foodAllowancePence: null,
    accommodationType: null,
    accommodationBudgetPence: null,
  }
}

function range(line: CostLine | undefined) {
  if (!line || !line.complete || line.lowPence == null || line.highPence == null) return null
  return { lowPence: line.lowPence, highPence: line.highPence }
}

function highest(values: (number | null | undefined)[]): number | null {
  const known = values.filter((v): v is number => v != null)
  return known.length ? Math.max(...known) : null
}

function asSavedItem(place: ViewerPlace, index: number): SavedItem {
  return {
    id: place.id,
    user_id: '',
    url: '',
    platform: 'web',
    title: place.title,
    description: null,
    thumbnail_url: null,
    screenshot_url: null,
    location_country: null,
    location_city: null,
    place_name: null,
    place_id: null,
    latitude: place.latitude,
    longitude: place.longitude,
    formatted_address: null,
    category: null,
    status: null,
    notes: null,
    planned_date: place.planned_date,
    itinerary_id: null,
    trip_position: index,
    created_at: '',
    updated_at: '',
    experience_kind: place.experience_kind,
    experience_id: place.experience_id,
  } as SavedItem
}

export function estimateViewerTrip(
  places: ViewerPlace[],
  origin: ViewerOrigin,
  baselines: Record<string, CanonicalExperienceCostBaseline>,
  options: ViewerOptions
): ViewerTrip {
  const profile = viewerProfile(origin, options)
  const transport = options.transport
  const fareMode = transport !== 'car' && transport !== 'walk_or_local'

  const seeds = places.map((place) => {
    const baseline = baselines[place.id] ?? null
    const seed = seedForSavedItem({ ...place, canonicalBaseline: baseline }, profile)
    const isStay =
      isStayCostKind(place.experience_kind, baseline?.experienceType ?? null) ||
      baseline?.category === 'places_to_stay'
    return { place, baseline, seed, isStay }
  })

  // One typical return fare for the whole trip, from the furthest place.
  const furthest = highest(seeds.map((s) => s.seed.roadMiles))
  const typicalFare =
    transport === 'train' && furthest != null && furthest >= 5 && furthest <= 500
      ? Math.round((furthest * 2 * TRAIN_PENCE_PER_MILE) / 100) * 100
      : null
  const typicalChildFare = typicalFare != null ? Math.round(typicalFare / 2) : null

  const adultFare = options.adultFarePence ?? typicalFare
  const childFare =
    options.childFarePence ??
    (options.adultFarePence != null ? options.adultFarePence : typicalChildFare)

  const rows: ViewerPlaceRow[] = []
  const tripPlaces: TripPlace[] = []

  for (const { place, seed, isStay } of seeds) {
    const status: Partial<Record<LineKey, PriceStatus>> = { ...seed.input.fieldStatus }
    const input: CostEstimateInput = { ...seed.input, transport, fieldStatus: status }

    if (fareMode) {
      input.adultFarePence = adultFare
      input.childFarePence = childFare
      status.travel = options.adultFarePence == null && options.childFarePence == null ? 'estimated' : 'manual'
    }
    if (options.parkingPence != null) {
      input.parkingPence = options.parkingPence
      status.parking = 'manual'
    }
    if (options.foodPencePerPersonPerDay != null) {
      input.foodPencePerPersonPerDay = options.foodPencePerPersonPerDay
      status.food = 'manual'
    }
    if (input.nights > 0 && options.stayPencePerNight != null) {
      input.accommodationPencePerNight = options.stayPencePerNight
      status.accommodation = 'manual'
    }

    const own = options.places[place.id]
    const ownAdult = own?.adultPence ?? null
    const ownChild = own?.childPence ?? null
    if (ownAdult != null) {
      input.adultTicketPence = ownAdult
      input.childTicketPence = ownChild ?? (ownAdult === 0 ? 0 : ownAdult)
      status.tickets = 'manual'
    } else if (isStay) {
      input.adultTicketPence = 0
      input.childTicketPence = 0
      input.ageRules = undefined
      status.tickets = 'manual'
    } else if (ownChild != null) {
      input.childTicketPence = ownChild
      if (input.adultTicketPence != null) status.tickets = 'manual'
    } else if (input.adultTicketPence === 0 && input.childTicketPence == null) {
      input.childTicketPence = 0
    }

    let estimate = calculateCost(input)
    if (!fareMode && options.travelGroupPence != null) {
      const amount = options.travelGroupPence
      estimate = {
        ...estimate,
        lines: estimate.lines.map((l) =>
          l.key === 'travel'
            ? { ...l, lowPence: amount, highPence: amount, complete: true, optional: false, source: 'manual', status: 'manual' }
            : l
        ),
      }
    }

    const line = (key: LineKey) => estimate.lines.find((l) => l.key === key)
    rows.push({
      id: place.id,
      title: place.title,
      adultPence: input.adultTicketPence,
      childPence: input.childTicketPence,
      fromDirectory: ownAdult == null && !isStay && input.adultTicketPence != null,
      isStay,
      needsChildPrice: splitParty(options.childAges, input.ageRules).child > 0 && (input.adultTicketPence ?? 0) > 0,
      group: range(line('tickets')),
      extras: range(line('extras')),
    })
    tripPlaces.push({
      id: place.id,
      title: place.title,
      estimate,
      nights: input.nights,
      day: place.planned_date ? place.planned_date.slice(0, 10) : null,
    })
  }

  const saved = places.map(asSavedItem)
  const legProfile: TravelProfile | null =
    transport === 'car'
      ? {
          ...profile,
          vehicleMpg: DEFAULT_VEHICLE.imperialMpg,
          fuelPricePencePerLitre: DEFAULT_VEHICLE.fuelPricePencePerLitre,
        }
      : null
  const expenses: TripExpenseLine[] = []
  for (let i = 0; i < places.length - 1; i++) {
    const key = `${places[i].id}:${places[i + 1].id}`
    const amount = options.legs[key]
    if (amount == null) continue
    expenses.push({
      id: key,
      itineraryId: '',
      kind: 'travel_leg',
      category: transport === 'car' ? 'car' : 'other',
      label: 'Between places',
      amountLowPence: amount,
      amountHighPence: amount,
      fromSavedItemId: places[i].id,
      toSavedItemId: places[i + 1].id,
    })
  }
  const legs = buildTravelLegs(saved, expenses, legProfile)
  const total = tripTotal(tripPlaces, { expenses, travelLegKeys: legs.map((l) => l.key) })

  let travelGroup: ViewerTrip['defaults']['travelGroup'] = null
  if (transport === 'car') {
    const base = options.travelGroupPence == null ? tripPlaces : null
    const carTrips =
      base ??
      seeds.map(({ place, seed }) => ({
        id: place.id,
        estimate: calculateCost(seed.input),
        nights: seed.input.nights,
        day: place.planned_date ? place.planned_date.slice(0, 10) : null,
      }))
    // Show one return journey, which is what a typed figure replaces.
    for (const t of carTrips) {
      const r = range(t.estimate?.lines.find((l) => l.key === 'travel'))
      if (r && (!travelGroup || r.highPence > travelGroup.highPence)) travelGroup = r
    }
  }

  const assumptions = total.assumptions.map((a) =>
    a === 'Travel between places is added separately when you price each leg.'
      ? 'Journeys between places are added when you give them a price.'
      : a
  )
  if (transport === 'car' && options.travelGroupPence == null) {
    assumptions.unshift('Driving uses a typical petrol car and an estimated road distance.')
  }
  if (transport === 'train' && typicalFare != null && options.adultFarePence == null) {
    assumptions.unshift('Train fares are a typical off-peak estimate. Check with the operator before you book.')
  }
  if (rows.some((r) => r.fromDirectory)) {
    assumptions.push('Some prices come from the FIBI directory. Your own figures replace them.')
  }
  assumptions.push('Prices are estimates, not live quotes.')

  const stays = seeds.filter((s) => s.seed.input.nights > 0)
  return {
    total,
    places: rows,
    legs,
    defaults: {
      travelGroup,
      adultFarePence: typicalFare,
      childFarePence: typicalChildFare,
      parkingPence: highest(seeds.map((s) => s.seed.input.parkingPence)),
      foodPencePerPersonPerDay: highest(seeds.map((s) => s.seed.input.foodPencePerPersonPerDay)),
      stayPencePerNight: highest(stays.map((s) => s.seed.input.accommodationPencePerNight)),
    },
    hasStay: stays.length > 0,
    usesAgeRules: seeds.some(
      (s) => !s.isStay && (s.baseline?.ageRules.freeUnderAge != null || s.baseline?.ageRules.adultFromAge != null)
    ),
    assumptions,
  }
}
