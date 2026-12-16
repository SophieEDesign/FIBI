import type { CostEstimateInput } from '@/lib/costing/types'

/**
 * Drop journey fields so shared totals never encode the owner's home or vehicle.
 * Place tickets, parking, food, stay and extras still count.
 */
export function stripJourneyForShare(
  inputs: CostEstimateInput | null
): CostEstimateInput | null {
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
