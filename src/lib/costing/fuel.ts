/** Imperial gallons to litres. Do not use US gallons. */
export const LITRES_PER_IMPERIAL_GALLON = 4.54609

/** Statute miles to kilometres. */
export const KM_PER_MILE = 1.609344

export interface FuelInput {
  returnMiles: number
  imperialMpg: number
  pricePencePerLitre: number
  vehicles: number
}

export interface EvInput {
  returnMiles: number
  kwhPer100km: number
  pricePencePerKwh: number
  vehicles: number
}

export function fuelLitres(returnMiles: number, imperialMpg: number): number | null {
  if (!(returnMiles >= 0) || !(imperialMpg > 0)) return null
  return (returnMiles / imperialMpg) * LITRES_PER_IMPERIAL_GALLON
}

/** Fuel cost in pence, rounded once at the end. Null when the inputs cannot be calculated. */
export function fuelCostPence(input: FuelInput): number | null {
  if (!(input.vehicles > 0) || !(input.pricePencePerLitre >= 0)) return null
  const litres = fuelLitres(input.returnMiles, input.imperialMpg)
  if (litres == null) return null
  return Math.round(litres * input.pricePencePerLitre * input.vehicles)
}

/** EV cost in pence from return miles, kWh/100km and a unit price. */
export function evCostPence(input: EvInput): number | null {
  if (!(input.returnMiles >= 0) || !(input.kwhPer100km > 0)) return null
  if (!(input.vehicles > 0) || !(input.pricePencePerKwh >= 0)) return null
  const km = input.returnMiles * KM_PER_MILE
  const kwh = (km / 100) * input.kwhPer100km
  return Math.round(kwh * input.pricePencePerKwh * input.vehicles)
}
