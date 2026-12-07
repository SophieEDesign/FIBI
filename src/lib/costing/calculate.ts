import { evCostPence, fuelCostPence } from '@/lib/costing/fuel'
import {
  CALCULATION_VERSION,
  type CostEstimate,
  type CostEstimateInput,
  type CostLine,
} from '@/lib/costing/types'

function line(
  partial: Omit<CostLine, 'highPence' | 'lowPence' | 'source'> & {
    pence: number | null
    source?: CostLine['source']
  }
): CostLine {
  return {
    key: partial.key,
    label: partial.label,
    lowPence: partial.pence,
    highPence: partial.pence,
    complete: partial.complete,
    optional: partial.optional,
    source: partial.source ?? 'estimate',
    note: partial.note,
  }
}

function sumComplete(lines: CostLine[]): number {
  return lines.reduce((sum, item) => {
    if (!item.complete || item.lowPence == null) return sum
    return sum + item.lowPence
  }, 0)
}

/**
 * Deterministic day-trip and short-stay estimate.
 * Unknown required costs stay null and mark the total incomplete.
 * A straight-line distance is never used as a driving cost.
 */
export function calculateCost(input: CostEstimateInput): CostEstimate {
  const assumptions: string[] = [
    'Prices are estimates in pounds, calculated in pence. They are not live quotes.',
  ]
  const missing: string[] = []
  const lines: CostLine[] = []
  const partySize = input.party.adults + input.party.childAges.length

  const returnMiles =
    input.distanceMiles == null
      ? null
      : input.distanceIsReturn
        ? input.distanceMiles
        : input.distanceMiles * 2

  if (!input.distanceIsReturn && input.distanceMiles != null) {
    assumptions.push('The distance you entered is one way. Fuel uses the return journey.')
  }
  if (input.distanceIsReturn && input.distanceMiles != null) {
    assumptions.push('Fuel uses the return distance you entered.')
  }

  if (input.routeSource === 'straight_line') {
    missing.push('Road distance')
    lines.push(
      line({
        key: 'travel',
        label: 'Driving',
        pence: null,
        complete: false,
        optional: false,
        note: 'A straight line is not a road distance, so it is not used for fuel.',
      })
    )
  } else if (returnMiles == null) {
    missing.push('Return distance')
    lines.push(
      line({
        key: 'travel',
        label: 'Driving',
        pence: null,
        complete: false,
        optional: false,
        note: 'Add a return distance, or mark the trip as having no drive.',
      })
    )
  } else if (input.fuelType === 'ev') {
    const pence = evCostPence({
      returnMiles,
      kwhPer100km: input.kwhPer100km ?? 0,
      pricePencePerKwh: input.electricityPricePencePerKwh ?? -1,
      vehicles: input.vehicles,
    })
    const ready = input.kwhPer100km != null && input.electricityPricePencePerKwh != null && pence != null
    if (!ready) missing.push('Electric vehicle running cost')
    lines.push(
      line({
        key: 'travel',
        label: 'Electric driving',
        pence: ready ? pence : null,
        complete: ready,
        optional: false,
        note: `${input.vehicles} vehicle${input.vehicles === 1 ? '' : 's'}. Home charging estimate. Vehicle finance and insurance are not included.`,
      })
    )
  } else {
    const pence = fuelCostPence({
      returnMiles,
      imperialMpg: input.imperialMpg ?? 0,
      pricePencePerLitre: input.fuelPricePencePerLitre ?? -1,
      vehicles: input.vehicles,
    })
    const ready = input.imperialMpg != null && input.fuelPricePencePerLitre != null && pence != null
    if (!ready) missing.push('Fuel')
    if (input.fuelType === 'hybrid') {
      assumptions.push('A hybrid uses the petrol calculation only. Electricity is not added on top.')
    }
    assumptions.push('Fuel uses imperial miles per gallon and litres. US gallons are not used.')
    lines.push(
      line({
        key: 'travel',
        label: 'Fuel',
        pence: ready ? pence : null,
        complete: ready,
        optional: false,
        note: `${input.vehicles} vehicle${input.vehicles === 1 ? '' : 's'}. Vehicle finance and insurance are not included.`,
      })
    )
  }

  const parkingKnown = input.parkingPence != null
  if (!parkingKnown) missing.push('Parking')
  lines.push(
    line({
      key: 'parking',
      label: 'Parking',
      pence: input.parkingPence,
      complete: parkingKnown,
      optional: false,
      source: 'manual',
      note: 'Enter 0 if you know there is no parking charge.',
    })
  )

  const tollsKnown = input.tollsPence != null
  if (!tollsKnown) {
    assumptions.push('Tolls and crossings are left out until you add them.')
  }
  lines.push(
    line({
      key: 'tolls',
      label: 'Tolls and crossings',
      pence: input.tollsPence,
      complete: true,
      optional: !tollsKnown,
      source: 'manual',
      note: tollsKnown ? 'The amount you entered for the group.' : 'Not included.',
    })
  )

  const needsChildPrice = input.party.childAges.length > 0
  const ticketsReady =
    input.adultTicketPence != null &&
    input.party.adults >= 0 &&
    (!needsChildPrice || input.childTicketPence != null)
  let ticketPence: number | null = null
  if (ticketsReady && input.adultTicketPence != null) {
    ticketPence =
      input.party.adults * input.adultTicketPence +
      input.party.childAges.length * (input.childTicketPence ?? 0)
  }
  if (!ticketsReady) missing.push('Tickets')
  lines.push(
    line({
      key: 'tickets',
      label: 'Tickets',
      pence: ticketPence,
      complete: ticketsReady,
      optional: false,
      source: 'manual',
      note: 'Enter 0 for free admission. Child prices apply to every child age you listed.',
    })
  )

  if (input.foodMode === 'skip') {
    assumptions.push('Food is left out of this estimate.')
    lines.push(
      line({
        key: 'food',
        label: 'Food',
        pence: null,
        complete: true,
        optional: true,
        note: 'Not included.',
      })
    )
  } else if (input.foodMode === 'group_total') {
    const known = input.foodGroupTotalPence != null
    if (!known) missing.push('Food')
    assumptions.push('Food is the group total you entered. The daily allowance is not added as well.')
    lines.push(
      line({
        key: 'food',
        label: 'Food',
        pence: input.foodGroupTotalPence,
        complete: known,
        optional: false,
        source: 'manual',
      })
    )
  } else {
    const days = input.nights === 0 ? 1 : input.nights + 1
    const known = input.foodPencePerPersonPerDay != null
    if (!known) missing.push('Food')
    assumptions.push(
      input.nights === 0
        ? 'Food uses one day, because this is a day out.'
        : `Food uses ${days} days for a ${input.nights}-night stay.`
    )
    const pence = known ? input.foodPencePerPersonPerDay! * partySize * days : null
    lines.push(
      line({
        key: 'food',
        label: 'Food',
        pence,
        complete: known,
        optional: false,
        source: 'estimate',
        note: 'Daily allowance for each person. A group total is not added as well.',
      })
    )
  }

  if (input.nights === 0) {
    assumptions.push('No overnight stay, so accommodation is not included.')
  } else {
    const stayReady =
      input.rooms != null &&
      input.rooms > 0 &&
      input.accommodationPencePerNight != null
    if (!stayReady) missing.push('Accommodation')
    const pence = stayReady
      ? input.rooms! * input.nights * input.accommodationPencePerNight!
      : null
    lines.push(
      line({
        key: 'accommodation',
        label: 'Accommodation',
        pence,
        complete: stayReady,
        optional: false,
        source: 'manual',
        note: 'Room price times nights. Taxes are included only if they are already in the price you entered.',
      })
    )
  }

  const required = lines.filter((item) => !item.optional)
  const complete = required.every((item) => item.complete)
  const known = sumComplete(lines.filter((item) => item.complete && !item.optional && item.lowPence != null))
  const total = complete ? known : null

  return {
    currency: 'GBP',
    calculationVersion: CALCULATION_VERSION,
    complete,
    totalLowPence: total,
    totalHighPence: total,
    knownLowPence: known,
    knownHighPence: known,
    perPersonLowPence: complete && partySize > 0 && total != null ? Math.round(total / partySize) : null,
    perPersonHighPence: complete && partySize > 0 && total != null ? Math.round(total / partySize) : null,
    partySize,
    lines,
    assumptions,
    missing,
  }
}
