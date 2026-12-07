import type { FuelType } from '@/lib/costing/types'

export type TransportPreference = 'car' | 'train' | 'mixed' | 'other'

export interface TravelProfile {
  id: string
  label: string
  isDefault: boolean
  originPostcode: string | null
  originTown: string | null
  originCountry: string
  originLatitude: number | null
  originLongitude: number | null
  currency: 'GBP'
  adults: number
  childAges: number[]
  transportPreference: TransportPreference
  preferredAirports: string[]
  preferredStations: string[]
  preferredPorts: string[]
  vehicleFuelType: FuelType
  vehicleMpg: number | null
  vehicleKwhPer100km: number | null
  fuelPricePencePerLitre: number | null
  electricityPricePencePerKwh: number | null
  vehicleCount: number
  foodAllowancePence: number | null
  accommodationType: string | null
  accommodationBudgetPence: number | null
}

export interface TravelProfileInput {
  label: string
  originPostcode: string | null
  originTown: string | null
  originCountry: string
  adults: number
  childAges: number[]
  transportPreference: TransportPreference
  preferredAirports: string[]
  preferredStations: string[]
  preferredPorts: string[]
  vehicleFuelType: FuelType
  vehicleMpg: number | null
  vehicleKwhPer100km: number | null
  fuelPricePencePerLitre: number | null
  electricityPricePencePerKwh: number | null
  vehicleCount: number
  foodAllowancePence: number | null
  accommodationType: string | null
  accommodationBudgetPence: number | null
}

type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

const TRANSPORT = new Set<TransportPreference>(['car', 'train', 'mixed', 'other'])
const FUEL = new Set<FuelType>(['petrol', 'diesel', 'hybrid', 'ev', 'other'])

function formatUkPostcode(value: string): string {
  const compact = value.toUpperCase().replace(/\s+/g, '')
  return `${compact.slice(0, -3)} ${compact.slice(-3)}`
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, max)
}

function textList(value: unknown, maxItems: number): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, maxItems)
    .map((item) => item.slice(0, 40))
}

function optionalMoney(value: unknown, name: string, max: number): ParseResult<number | null> {
  if (value == null || value === '') return { ok: true, value: null }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > max) {
    return { ok: false, error: `${name} needs to be a whole number of pence.` }
  }
  return { ok: true, value }
}

function optionalMeasure(value: unknown, name: string, max: number): ParseResult<number | null> {
  if (value == null || value === '') return { ok: true, value: null }
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > max) {
    return { ok: false, error: `${name} needs to be greater than 0.` }
  }
  return { ok: true, value: Math.round(value * 100) / 100 }
}

export function parseTravelProfileInput(body: unknown): ParseResult<TravelProfileInput> {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'That profile could not be read.' }
  }
  const raw = body as Record<string, unknown>
  const label = cleanText(raw.label, 40) ?? 'Home'
  const adults = raw.adults
  if (typeof adults !== 'number' || !Number.isInteger(adults) || adults < 0 || adults > 30) {
    return { ok: false, error: 'Adults need to be a whole number from 0 to 30.' }
  }
  if (!Array.isArray(raw.childAges) || raw.childAges.length > 12) {
    return { ok: false, error: 'Add up to 12 children, using ages only.' }
  }
  const childAges: number[] = []
  for (const age of raw.childAges) {
    if (typeof age !== 'number' || !Number.isInteger(age) || age < 0 || age > 17) {
      return { ok: false, error: 'Child ages need to be from 0 to 17. Names are not needed.' }
    }
    childAges.push(age)
  }
  const transport = raw.transportPreference
  if (typeof transport !== 'string' || !TRANSPORT.has(transport as TransportPreference)) {
    return { ok: false, error: 'Choose how you usually travel.' }
  }
  const fuel = raw.vehicleFuelType
  if (typeof fuel !== 'string' || !FUEL.has(fuel as FuelType)) {
    return { ok: false, error: 'Choose a fuel type.' }
  }
  const vehicles = raw.vehicleCount
  if (typeof vehicles !== 'number' || !Number.isInteger(vehicles) || vehicles < 1 || vehicles > 10) {
    return { ok: false, error: 'Vehicles need to be a whole number from 1 to 10.' }
  }
  const mpg = optionalMeasure(raw.vehicleMpg, 'Miles per gallon', 200)
  if (!mpg.ok) return mpg
  const kwh = optionalMeasure(raw.vehicleKwhPer100km, 'kWh per 100 km', 100)
  if (!kwh.ok) return kwh
  const fuelPrice = optionalMoney(raw.fuelPricePencePerLitre, 'Fuel price', 2000)
  if (!fuelPrice.ok) return fuelPrice
  const elec = optionalMoney(raw.electricityPricePencePerKwh, 'Electricity price', 500)
  if (!elec.ok) return elec
  const food = optionalMoney(raw.foodAllowancePence, 'Food allowance', 100_000)
  if (!food.ok) return food
  const stay = optionalMoney(raw.accommodationBudgetPence, 'Accommodation budget', 1_000_000)
  if (!stay.ok) return stay

  const postcode = cleanText(raw.originPostcode, 12)
  if (postcode && !/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(postcode)) {
    return { ok: false, error: 'That postcode does not look like a UK postcode.' }
  }

  return {
    ok: true,
    value: {
      label,
      originPostcode: postcode ? formatUkPostcode(postcode) : null,
      originTown: cleanText(raw.originTown, 80),
      originCountry: 'GB',
      adults,
      childAges,
      transportPreference: transport as TransportPreference,
      preferredAirports: textList(raw.preferredAirports, 6),
      preferredStations: textList(raw.preferredStations, 6),
      preferredPorts: textList(raw.preferredPorts, 6),
      vehicleFuelType: fuel as FuelType,
      vehicleMpg: mpg.value,
      vehicleKwhPer100km: kwh.value,
      fuelPricePencePerLitre: fuelPrice.value,
      electricityPricePencePerKwh: elec.value,
      vehicleCount: vehicles,
      foodAllowancePence: food.value,
      accommodationType: cleanText(raw.accommodationType, 40),
      accommodationBudgetPence: stay.value,
    },
  }
}

export function travelProfileToRow(userId: string, input: TravelProfileInput, coords?: {
  latitude: number | null
  longitude: number | null
}) {
  return {
    user_id: userId,
    label: input.label,
    is_default: true,
    origin_postcode: input.originPostcode,
    origin_town: input.originTown,
    origin_country: input.originCountry,
    origin_latitude: coords?.latitude ?? null,
    origin_longitude: coords?.longitude ?? null,
    currency: 'GBP',
    adults: input.adults,
    child_ages: input.childAges,
    transport_preference: input.transportPreference,
    preferred_airports: input.preferredAirports,
    preferred_stations: input.preferredStations,
    preferred_ports: input.preferredPorts,
    vehicle_fuel_type: input.vehicleFuelType,
    vehicle_mpg: input.vehicleMpg,
    vehicle_kwh_per_100km: input.vehicleKwhPer100km,
    fuel_price_pence_per_litre: input.fuelPricePencePerLitre,
    electricity_price_pence_per_kwh: input.electricityPricePencePerKwh,
    vehicle_count: input.vehicleCount,
    food_allowance_pence: input.foodAllowancePence,
    accommodation_type: input.accommodationType,
    accommodation_budget_pence: input.accommodationBudgetPence,
  }
}

export function rowToTravelProfile(row: Record<string, unknown>): TravelProfile {
  return {
    id: String(row.id),
    label: String(row.label ?? 'Home'),
    isDefault: row.is_default !== false,
    originPostcode: (row.origin_postcode as string | null) ?? null,
    originTown: (row.origin_town as string | null) ?? null,
    originCountry: 'GB',
    originLatitude: row.origin_latitude == null ? null : Number(row.origin_latitude),
    originLongitude: row.origin_longitude == null ? null : Number(row.origin_longitude),
    currency: 'GBP',
    adults: Number(row.adults ?? 2),
    childAges: Array.isArray(row.child_ages) ? row.child_ages.map((age) => Number(age)) : [],
    transportPreference: (row.transport_preference as TransportPreference) ?? 'car',
    preferredAirports: Array.isArray(row.preferred_airports) ? row.preferred_airports.map(String) : [],
    preferredStations: Array.isArray(row.preferred_stations) ? row.preferred_stations.map(String) : [],
    preferredPorts: Array.isArray(row.preferred_ports) ? row.preferred_ports.map(String) : [],
    vehicleFuelType: (row.vehicle_fuel_type as FuelType) ?? 'petrol',
    vehicleMpg: row.vehicle_mpg == null ? null : Number(row.vehicle_mpg),
    vehicleKwhPer100km: row.vehicle_kwh_per_100km == null ? null : Number(row.vehicle_kwh_per_100km),
    fuelPricePencePerLitre:
      row.fuel_price_pence_per_litre == null ? null : Number(row.fuel_price_pence_per_litre),
    electricityPricePencePerKwh:
      row.electricity_price_pence_per_kwh == null ? null : Number(row.electricity_price_pence_per_kwh),
    vehicleCount: Number(row.vehicle_count ?? 1),
    foodAllowancePence: row.food_allowance_pence == null ? null : Number(row.food_allowance_pence),
    accommodationType: (row.accommodation_type as string | null) ?? null,
    accommodationBudgetPence:
      row.accommodation_budget_pence == null ? null : Number(row.accommodation_budget_pence),
  }
}
