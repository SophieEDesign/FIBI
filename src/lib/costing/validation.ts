import type { CostEstimateInput, FoodMode, FuelType, Party, RouteSource } from '@/lib/costing/types'

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

const FUEL_TYPES = new Set<FuelType>(['petrol', 'diesel', 'hybrid', 'ev', 'other'])
const FOOD_MODES = new Set<FoodMode>(['allowance', 'group_total', 'skip'])
const ROUTE_SOURCES = new Set<RouteSource>(['manual', 'google_routes', 'straight_line'])

function intField(value: unknown, name: string, min: number, max: number): ParseResult<number> {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return { ok: false, error: `${name} must be a whole number.` }
  }
  if (value < min || value > max) {
    return { ok: false, error: `${name} must be between ${min} and ${max}.` }
  }
  return { ok: true, value }
}

function optionalPence(value: unknown, name: string): ParseResult<number | null> {
  if (value == null) return { ok: true, value: null }
  const parsed = intField(value, name, 0, 10_000_000)
  if (!parsed.ok) return parsed
  return { ok: true, value: parsed.value }
}

function optionalNumber(
  value: unknown,
  name: string,
  min: number,
  max: number
): ParseResult<number | null> {
  if (value == null) return { ok: true, value: null }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    return { ok: false, error: `${name} must be between ${min} and ${max}.` }
  }
  return { ok: true, value }
}

export function parseParty(adults: unknown, childAges: unknown): ParseResult<Party> {
  const adultsParsed = intField(adults, 'Adults', 0, 30)
  if (!adultsParsed.ok) return adultsParsed
  if (!Array.isArray(childAges) || childAges.length > 12) {
    return { ok: false, error: 'Add up to 12 children, using ages only.' }
  }
  const ages: number[] = []
  for (const age of childAges) {
    const parsed = intField(age, 'Child age', 0, 17)
    if (!parsed.ok) return { ok: false, error: 'Child ages need to be from 0 to 17. Names are not needed.' }
    ages.push(parsed.value)
  }
  if (adultsParsed.value + ages.length < 1) {
    return { ok: false, error: 'Add at least one adult or child.' }
  }
  return { ok: true, value: { adults: adultsParsed.value, childAges: ages } }
}

export function parseCostEstimateInput(body: unknown): ParseResult<CostEstimateInput> {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'That estimate could not be read.' }
  }
  const raw = body as Record<string, unknown>
  const party = parseParty(raw.adults, raw.childAges)
  if (!party.ok) return party

  const nights = intField(raw.nights ?? 0, 'Nights', 0, 60)
  if (!nights.ok) return nights
  const vehicles = intField(raw.vehicles ?? 1, 'Vehicles', 1, 10)
  if (!vehicles.ok) return vehicles

  const fuelType = raw.fuelType
  if (typeof fuelType !== 'string' || !FUEL_TYPES.has(fuelType as FuelType)) {
    return { ok: false, error: 'Choose a fuel type.' }
  }
  const foodMode = raw.foodMode
  if (typeof foodMode !== 'string' || !FOOD_MODES.has(foodMode as FoodMode)) {
    return { ok: false, error: 'Choose how food should be counted.' }
  }
  const routeSource = raw.routeSource ?? 'manual'
  if (typeof routeSource !== 'string' || !ROUTE_SOURCES.has(routeSource as RouteSource)) {
    return { ok: false, error: 'That route source is not available.' }
  }

  const distance = optionalNumber(raw.distanceMiles ?? null, 'Distance', 0, 2000)
  if (!distance.ok) return distance

  const mpg = optionalNumber(raw.imperialMpg ?? null, 'Miles per gallon', 0.1, 200)
  if (!mpg.ok) return mpg
  const kwh = optionalNumber(raw.kwhPer100km ?? null, 'kWh per 100 km', 0.1, 100)
  if (!kwh.ok) return kwh
  const fuelPrice = optionalPence(raw.fuelPricePencePerLitre ?? null, 'Fuel price')
  if (!fuelPrice.ok) return fuelPrice
  const elec = optionalPence(raw.electricityPricePencePerKwh ?? null, 'Electricity price')
  if (!elec.ok) return elec
  const parking = optionalPence(raw.parkingPence ?? null, 'Parking')
  if (!parking.ok) return parking
  const tolls = optionalPence(raw.tollsPence ?? null, 'Tolls')
  if (!tolls.ok) return tolls
  const adult = optionalPence(raw.adultTicketPence ?? null, 'Adult ticket')
  if (!adult.ok) return adult
  const child = optionalPence(raw.childTicketPence ?? null, 'Child ticket')
  if (!child.ok) return child
  const foodDay = optionalPence(raw.foodPencePerPersonPerDay ?? null, 'Food allowance')
  if (!foodDay.ok) return foodDay
  const foodGroup = optionalPence(raw.foodGroupTotalPence ?? null, 'Food total')
  if (!foodGroup.ok) return foodGroup
  const nightly = optionalPence(raw.accommodationPencePerNight ?? null, 'Nightly price')
  if (!nightly.ok) return nightly
  const rooms =
    raw.rooms == null ? { ok: true as const, value: null } : intField(raw.rooms, 'Rooms', 1, 20)
  if (!rooms.ok) return rooms

  return {
    ok: true,
    value: {
      party: party.value,
      nights: nights.value,
      distanceIsReturn: raw.distanceIsReturn !== false,
      distanceMiles: distance.value,
      routeSource: routeSource as RouteSource,
      fuelType: fuelType as FuelType,
      imperialMpg: mpg.value,
      kwhPer100km: kwh.value,
      fuelPricePencePerLitre: fuelPrice.value,
      electricityPricePencePerKwh: elec.value,
      vehicles: vehicles.value,
      parkingPence: parking.value,
      tollsPence: tolls.value,
      adultTicketPence: adult.value,
      childTicketPence: child.value,
      foodMode: foodMode as FoodMode,
      foodPencePerPersonPerDay: foodDay.value,
      foodGroupTotalPence: foodGroup.value,
      rooms: rooms.value,
      accommodationPencePerNight: nightly.value,
    },
  }
}

