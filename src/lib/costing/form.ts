import { penceToPoundsInput, poundsToPence } from '@/lib/costing/currency'
import type {
  CostEstimateInput,
  FoodMode,
  FuelType,
  LineKey,
  PriceStatus,
  RouteSource,
  TransportMode,
} from '@/lib/costing/types'

/** Everything the calculator shows is held as text, exactly as the person typed it. */
export interface CostFormState {
  adults: string
  childAges: string
  freeUnderAge: string
  adultFromAge: string
  nights: string
  rooms: string
  transport: TransportMode
  /** One way. */
  miles: string
  routeSource: RouteSource
  fuelType: FuelType
  mpg: string
  kwh: string
  fuelPrice: string
  electricityPrice: string
  vehicles: string
  parking: string
  tolls: string
  adultFare: string
  childFare: string
  transfers: string
  adultTicket: string
  childTicket: string
  foodMode: FoodMode
  foodAllowance: string
  foodGroup: string
  stayPerNight: string
  extras: string
  fieldStatus: Partial<Record<LineKey, PriceStatus>>
  /** True when MPG and pump price were assumed, not the person's own. */
  vehicleAssumed: boolean
  touched: string[]
}

const round1 = (n: number) => String(Math.round(n * 10) / 10)

export function inputToForm(input: CostEstimateInput): CostFormState {
  const oneWay =
    input.distanceMiles == null ? '' : round1(input.distanceIsReturn ? input.distanceMiles / 2 : input.distanceMiles)
  return {
    adults: String(input.party.adults),
    childAges: input.party.childAges.join(', '),
    freeUnderAge: input.ageRules?.freeUnderAge == null ? '' : String(input.ageRules.freeUnderAge),
    adultFromAge: input.ageRules?.adultFromAge == null ? '' : String(input.ageRules.adultFromAge),
    nights: String(input.nights),
    rooms: input.rooms == null ? '' : String(input.rooms),
    transport: input.transport ?? 'car',
    miles: oneWay,
    routeSource: input.routeSource === 'straight_line' ? 'manual' : input.routeSource,
    fuelType: input.fuelType,
    mpg: input.imperialMpg == null ? '' : String(input.imperialMpg),
    kwh: input.kwhPer100km == null ? '' : String(input.kwhPer100km),
    fuelPrice: penceToPoundsInput(input.fuelPricePencePerLitre),
    electricityPrice: penceToPoundsInput(input.electricityPricePencePerKwh),
    vehicles: String(input.vehicles),
    parking: penceToPoundsInput(input.parkingPence),
    tolls: penceToPoundsInput(input.tollsPence),
    adultFare: penceToPoundsInput(input.adultFarePence ?? null),
    childFare: penceToPoundsInput(input.childFarePence ?? null),
    transfers: penceToPoundsInput(input.transfersPence ?? null),
    adultTicket: penceToPoundsInput(input.adultTicketPence),
    childTicket: penceToPoundsInput(input.childTicketPence),
    foodMode: input.foodMode,
    foodAllowance: penceToPoundsInput(input.foodPencePerPersonPerDay),
    foodGroup: penceToPoundsInput(input.foodGroupTotalPence),
    stayPerNight: penceToPoundsInput(input.accommodationPencePerNight),
    extras: penceToPoundsInput(input.extraSpendPence ?? null),
    fieldStatus: { ...(input.fieldStatus ?? {}) },
    vehicleAssumed: input.fieldStatus?.travel === 'estimated' && (input.transport ?? 'car') === 'car',
    touched: [],
  }
}

export type FormErrors = Partial<Record<keyof CostFormState, string>>

function pence(value: string, field: keyof CostFormState, errors: FormErrors): number | null {
  const parsed = poundsToPence(value)
  if (parsed === 'invalid') {
    errors[field] = 'Enter pounds, such as 10 or 10.50.'
    return null
  }
  return parsed
}

function number(value: string, field: keyof CostFormState, errors: FormErrors, min: number, max: number): number | null {
  if (value.trim() === '') return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < min || n > max) {
    errors[field] = `Enter a number from ${min} to ${max}.`
    return null
  }
  return n
}

function whole(value: string, field: keyof CostFormState, errors: FormErrors, min: number, max: number): number | null {
  const n = number(value, field, errors, min, max)
  if (n != null && !Number.isInteger(n)) {
    errors[field] = 'Enter a whole number.'
    return null
  }
  return n
}

/**
 * Turns the form into engine input. A blank or invalid box is unknown, never zero.
 * Typed figures are labelled as the person's own. Untouched assumptions stay labelled as estimates.
 */
export function formToInput(form: CostFormState): { input: CostEstimateInput; errors: FormErrors } {
  const errors: FormErrors = {}

  const adults = whole(form.adults, 'adults', errors, 0, 30) ?? 0
  const ageTokens = form.childAges.split(/[\s,]+/).filter(Boolean)
  const childAges: number[] = []
  for (const token of ageTokens) {
    const n = Number(token)
    if (!Number.isInteger(n) || n < 0 || n > 17) {
      errors.childAges = 'Use ages from 0 to 17, separated by commas.'
      continue
    }
    childAges.push(n)
  }
  if (childAges.length > 12) {
    errors.childAges = 'Up to 12 children.'
    childAges.length = 12
  }

  const nights = whole(form.nights, 'nights', errors, 0, 60) ?? 0
  const car = form.transport === 'car'
  const miles = number(form.miles, 'miles', errors, 0, 2000)

  const status: Partial<Record<LineKey, PriceStatus>> = { ...form.fieldStatus }
  if (car && form.routeSource === 'manual') {
    const vehicleStillAssumed =
      form.vehicleAssumed && !(form.touched.includes('mpg') && form.touched.includes('fuelPrice'))
    status.travel = vehicleStillAssumed ? 'estimated' : 'manual'
  }

  const input: CostEstimateInput = {
    party: { adults, childAges },
    nights,
    transport: form.transport,
    distanceIsReturn: false,
    distanceMiles: miles,
    routeSource: form.routeSource,
    fuelType: form.fuelType,
    imperialMpg: number(form.mpg, 'mpg', errors, 0.1, 200),
    kwhPer100km: number(form.kwh, 'kwh', errors, 0.1, 100),
    fuelPricePencePerLitre: pence(form.fuelPrice, 'fuelPrice', errors),
    electricityPricePencePerKwh: pence(form.electricityPrice, 'electricityPrice', errors),
    vehicles: whole(form.vehicles, 'vehicles', errors, 1, 10) ?? 1,
    adultFarePence: pence(form.adultFare, 'adultFare', errors),
    childFarePence: pence(form.childFare, 'childFare', errors),
    transfersPence: pence(form.transfers, 'transfers', errors),
    extraSpendPence: pence(form.extras, 'extras', errors),
    ageRules: {
      freeUnderAge: whole(form.freeUnderAge, 'freeUnderAge', errors, 0, 18),
      adultFromAge: whole(form.adultFromAge, 'adultFromAge', errors, 0, 18),
    },
    parkingPence: pence(form.parking, 'parking', errors),
    tollsPence: pence(form.tolls, 'tolls', errors),
    adultTicketPence: pence(form.adultTicket, 'adultTicket', errors),
    childTicketPence: pence(form.childTicket, 'childTicket', errors),
    foodMode: form.foodMode,
    foodPencePerPersonPerDay: pence(form.foodAllowance, 'foodAllowance', errors),
    foodGroupTotalPence: pence(form.foodGroup, 'foodGroup', errors),
    rooms: whole(form.rooms, 'rooms', errors, 1, 20),
    accommodationPencePerNight: pence(form.stayPerNight, 'stayPerNight', errors),
    fieldStatus: status,
  }
  return { input, errors }
}

/** The cost API takes a flat body. Party is sent as `adults` and `childAges`. */
export function toRequestBody(input: CostEstimateInput): Record<string, unknown> {
  const { party, ...rest } = input
  return { ...rest, adults: party.adults, childAges: party.childAges }
}
