import { evCostPence, fuelCostPence } from '@/lib/costing/fuel'
import {
  CALCULATION_VERSION,
  type AgeRules,
  type Confidence,
  type CostEstimate,
  type CostEstimateInput,
  type CostLine,
  type LineKey,
  type PriceStatus,
} from '@/lib/costing/types'

/** Typical-figure ranges. A typical figure is never shown as a single exact price. */
export const ESTIMATE_SPREAD = { low: 0.85, high: 1.15 } as const
/** An estimated road distance is less certain than a typical ticket price. */
export const ROAD_ESTIMATE_SPREAD = { low: 0.85, high: 1.25 } as const

interface LineArgs {
  key: LineKey
  label: string
  /** Null means unknown. */
  pence: number | null
  complete: boolean
  optional: boolean
  status: PriceStatus
  spread?: { low: number; high: number }
  note?: string
}

/**
 * Estimated ranges are held in whole pounds, low end down and high end up, so the
 * rows shown on screen add up to the total shown.
 */
function line(args: LineArgs): CostLine {
  const useSpread = args.pence != null && args.status === 'estimated'
  const spread = args.spread ?? ESTIMATE_SPREAD
  return {
    key: args.key,
    label: args.label,
    lowPence:
      args.pence == null ? null : useSpread ? Math.floor(Math.round(args.pence * spread.low) / 100) * 100 : args.pence,
    highPence:
      args.pence == null ? null : useSpread ? Math.ceil(Math.round(args.pence * spread.high) / 100) * 100 : args.pence,
    complete: args.complete,
    optional: args.optional,
    source: args.status === 'estimated' || args.status === 'calculated' ? 'estimate' : 'manual',
    status: args.complete ? args.status : 'unknown',
    note: args.note,
  }
}

function fieldStatus(input: CostEstimateInput, key: LineKey): PriceStatus {
  return input.fieldStatus?.[key] ?? 'manual'
}

/** How many adults, free children, child-price children and adult-price children are travelling. */
export function splitParty(childAges: number[], rules?: AgeRules) {
  let free = 0
  let child = 0
  let adultPriced = 0
  for (const age of childAges) {
    if (rules?.freeUnderAge != null && age < rules.freeUnderAge) free += 1
    else if (rules?.adultFromAge != null && age >= rules.adultFromAge) adultPriced += 1
    else child += 1
  }
  return { free, child, adultPriced }
}

function sumLow(lines: CostLine[]): number {
  return lines.reduce((sum, item) => sum + (item.complete && item.lowPence != null ? item.lowPence : 0), 0)
}

function sumHigh(lines: CostLine[]): number {
  return lines.reduce((sum, item) => sum + (item.complete && item.highPence != null ? item.highPence : 0), 0)
}

/**
 * Deterministic day-out and short-stay estimate.
 * Unknown required costs stay null and mark the total incomplete. Missing is never zero.
 * A straight-line distance is never used as a driving cost. Use `estimated_road` for a labelled range.
 */
export function calculateCost(input: CostEstimateInput): CostEstimate {
  const assumptions: string[] = [
    'Prices are estimates in pounds, calculated in pence. They are not live quotes.',
  ]
  const missing: string[] = []
  const lines: CostLine[] = []
  const partySize = input.party.adults + input.party.childAges.length
  const transport = input.transport ?? 'car'
  const isCar = transport === 'car'
  const rules = input.ageRules
  const split = splitParty(input.party.childAges, rules)
  const payingAdults = input.party.adults + split.adultPriced

  const returnMiles =
    input.distanceMiles == null
      ? null
      : input.distanceIsReturn
        ? input.distanceMiles
        : input.distanceMiles * 2

  // ---- Getting there ----
  if (isCar) {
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
          status: 'unknown',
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
          status: 'unknown',
          note: 'Add a return distance, or mark the trip as having no drive.',
        })
      )
    } else {
      const roadEstimated = input.routeSource === 'estimated_road'
      if (roadEstimated) {
        assumptions.push('Road distance is estimated from the straight line. Check it in your maps app.')
      }
      // An assumed vehicle (typical MPG and pump price) keeps the driving line labelled as estimated.
      const assumedVehicle = input.fieldStatus?.travel === 'estimated'
      const travelStatus: PriceStatus = roadEstimated || assumedVehicle ? 'estimated' : 'calculated'
      const spread = roadEstimated ? ROAD_ESTIMATE_SPREAD : undefined

      if (input.fuelType === 'ev') {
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
            status: travelStatus,
            spread,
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
            status: travelStatus,
            spread,
            note: `${input.vehicles} vehicle${input.vehicles === 1 ? '' : 's'}. Vehicle finance and insurance are not included.`,
          })
        )
      }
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
        status: fieldStatus(input, 'parking'),
        note: 'Enter 0 if you know there is no parking charge.',
      })
    )

    const tollsKnown = input.tollsPence != null
    if (!tollsKnown) assumptions.push('Tolls and crossings are left out until you add them.')
    lines.push(
      line({
        key: 'tolls',
        label: 'Tolls and crossings',
        pence: input.tollsPence,
        complete: true,
        optional: !tollsKnown,
        status: tollsKnown ? fieldStatus(input, 'tolls') : 'unknown',
        note: tollsKnown ? 'The amount you entered for the group.' : 'Not included.',
      })
    )
  } else if (transport === 'walk_or_local') {
    assumptions.push('Local travel is not charged here. Add transfers if you need them.')
    lines.push(
      line({
        key: 'travel',
        label: 'Local travel',
        pence: 0,
        complete: true,
        optional: false,
        status: 'manual',
        note: 'Walking or local transport. Add transfers if there is a cost.',
      })
    )
  } else {
    const label =
      transport === 'train' ? 'Train fares' : transport === 'coach' ? 'Coach fares' : transport === 'flight' ? 'Flights' : 'Ferry'
    const adultFare = input.adultFarePence ?? null
    const childFare = input.childFarePence ?? null
    const needsChildFare = split.child > 0
    const ready = adultFare != null && (!needsChildFare || childFare != null)
    if (!ready) missing.push(label)
    const pence = ready ? payingAdults * adultFare! + split.child * (childFare ?? 0) : null
    assumptions.push(
      `${label} are typed or estimated by you. FIBI is not checking live fares yet, so check the operator before you book.`
    )
    lines.push(
      line({
        key: 'travel',
        label,
        pence,
        complete: ready,
        optional: false,
        status: fieldStatus(input, 'travel'),
        note:
          split.free > 0
            ? `Return fares. ${split.free} child${split.free === 1 ? '' : 'ren'} travel${split.free === 1 ? 's' : ''} free under ${rules?.freeUnderAge}.`
            : 'Return fares for the whole group.',
      })
    )
  }

  // ---- Transfers ----
  if (input.transfersPence != null) {
    lines.push(
      line({
        key: 'transfers',
        label: 'Transfers',
        pence: input.transfersPence,
        complete: true,
        optional: false,
        status: fieldStatus(input, 'transfers'),
        note: 'Taxis, airport buses or local trains, for the whole group.',
      })
    )
  } else if (!isCar && transport !== 'walk_or_local') {
    assumptions.push('Local transfers at either end are left out until you add them.')
  }

  // ---- Tickets ----
  const needsChildPrice = split.child > 0
  const ticketsReady =
    input.adultTicketPence != null && (!needsChildPrice || input.childTicketPence != null)
  let ticketPence: number | null = null
  if (ticketsReady && input.adultTicketPence != null) {
    ticketPence = payingAdults * input.adultTicketPence + split.child * (input.childTicketPence ?? 0)
  }
  if (!ticketsReady) missing.push('Tickets')
  lines.push(
    line({
      key: 'tickets',
      label: 'Tickets',
      pence: ticketPence,
      complete: ticketsReady,
      optional: false,
      status: fieldStatus(input, 'tickets'),
      note:
        split.free > 0 || split.adultPriced > 0
          ? `Uses children's ages: ${split.free} free, ${split.child} at the child price, ${split.adultPriced} at the adult price.`
          : 'Enter 0 for free admission. Child prices apply to every child you listed.',
    })
  )

  // ---- Food ----
  if (input.foodMode === 'skip') {
    assumptions.push('Food is left out of this estimate.')
    lines.push(
      line({
        key: 'food',
        label: 'Food',
        pence: null,
        complete: true,
        optional: true,
        status: 'unknown',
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
        status: fieldStatus(input, 'food'),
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
        status: input.fieldStatus?.food ?? 'estimated',
        note: 'Daily allowance for each person. A group total is not added as well.',
      })
    )
  }

  // ---- Stay ----
  if (input.nights === 0) {
    assumptions.push('No overnight stay, so accommodation is not included.')
  } else {
    const stayReady =
      input.rooms != null && input.rooms > 0 && input.accommodationPencePerNight != null
    if (!stayReady) missing.push('Accommodation')
    const pence = stayReady ? input.rooms! * input.nights * input.accommodationPencePerNight! : null
    lines.push(
      line({
        key: 'accommodation',
        label: 'Accommodation',
        pence,
        complete: stayReady,
        optional: false,
        status: fieldStatus(input, 'accommodation'),
        note: 'Room price times nights. Taxes are included only if they are already in the price you entered.',
      })
    )
  }

  // ---- Extras ----
  if (input.extraSpendPence != null) {
    lines.push(
      line({
        key: 'extras',
        label: 'Additional spending',
        pence: input.extraSpendPence,
        complete: true,
        optional: false,
        status: fieldStatus(input, 'extras'),
        note: 'Souvenirs, activities, anything else, for the group.',
      })
    )
  }

  const required = lines.filter((item) => !item.optional)
  const complete = required.every((item) => item.complete)
  const counted = lines.filter((item) => item.complete && !item.optional && item.lowPence != null)
  const knownLow = sumLow(counted)
  const knownHigh = sumHigh(counted)
  const totalLow = complete ? knownLow : null
  const totalHigh = complete ? knownHigh : null
  const anyEstimated = counted.some((item) => item.status === 'estimated')
  const confidence: Confidence = !complete ? 'incomplete' : anyEstimated ? 'estimated' : 'exact'

  return {
    currency: 'GBP',
    calculationVersion: CALCULATION_VERSION,
    complete,
    confidence,
    totalLowPence: totalLow,
    totalHighPence: totalHigh,
    knownLowPence: knownLow,
    knownHighPence: knownHigh,
    perPersonLowPence: totalLow != null && partySize > 0 ? Math.round(totalLow / partySize) : null,
    perPersonHighPence: totalHigh != null && partySize > 0 ? Math.round(totalHigh / partySize) : null,
    partySize,
    lines,
    assumptions,
    missing,
  }
}
