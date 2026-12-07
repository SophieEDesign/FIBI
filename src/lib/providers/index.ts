/**
 * Provider registry.
 *
 * STATUS: SCAFFOLDING. Every provider here is an estimate, a manual prompt, or unavailable.
 * There are no live adapters, so `createProviders` can never return a `live` provider today.
 * The flags below are the switch a future live adapter would sit behind.
 * Nothing in this folder makes a network request.
 */
import { calculateCost } from '@/lib/costing/calculate'
import { estimateRoad } from '@/lib/costing/distance'
import { CATALOGUE } from '@/lib/discover/catalogue'
import { seasonMultiplier, TRAIN_PENCE_PER_MILE } from '@/lib/discover/afford'
import type {
  AffiliateProvider,
  EventListing,
  EventProvider,
  FerryProvider,
  FlightProvider,
  JourneyQuery,
  PriceQuote,
  ProviderKind,
  ProviderMeta,
  ProviderRegistry,
  ProviderResult,
  RailProvider,
  SeasonalProvider,
  StayProvider,
  TicketProvider,
} from '@/lib/providers/types'

export * from '@/lib/providers/types'

type Env = Record<string, string | undefined>

const KINDS: ProviderKind[] = ['flights', 'rail', 'ferries', 'stays', 'tickets', 'events', 'seasonal', 'affiliate']

/**
 * Live providers are off unless the owner turns them on, kind by kind:
 *   ENABLE_LIVE_PROVIDERS=true  and  ENABLE_PROVIDER_FLIGHTS=true  (and so on)
 * Even then, a kind only goes live if an adapter is registered in LIVE_ADAPTERS.
 */
export function liveRequested(kind: ProviderKind, env: Env = process.env): boolean {
  return env.ENABLE_LIVE_PROVIDERS === 'true' && env[`ENABLE_PROVIDER_${kind.toUpperCase()}`] === 'true'
}

/** Empty on purpose. A live adapter is added here once access and terms are confirmed. */
export const LIVE_ADAPTERS: Partial<ProviderRegistry> = {}

const meta = (id: string, kind: ProviderKind, mode: ProviderMeta['mode'], label: string): ProviderMeta => ({
  id,
  kind,
  mode,
  label,
})

const now = () => new Date().toISOString()

function unavailable(provider: ProviderMeta, reason: string): ProviderResult {
  return { provider, quote: null, reason }
}

/** A typical off-peak rail return, from the distance between two places. Not a fare. */
class EstimateRailProvider implements RailProvider {
  readonly meta = meta('estimate-rail', 'rail', 'estimate', 'Typical rail return. Not a fare.')

  async quote(query: JourneyQuery): Promise<ProviderResult> {
    const road = estimateRoad(query.from, query.to)
    if (road.roadMiles < 5 || road.roadMiles > 500) {
      return unavailable(this.meta, 'Too short or too far for a typical rail estimate.')
    }
    const trips = query.returnTrip ? 2 : 1
    const adult = road.roadMiles * trips * TRAIN_PENCE_PER_MILE
    const child = adult / 2
    const base = adult * query.party.adults + child * query.party.childAges.length
    const quote: PriceQuote = {
      lowPence: Math.round(base * 0.85),
      highPence: Math.round(base * 1.15),
      status: 'estimated',
      source: this.meta.id,
      checkedAt: now(),
      note: 'About 20p a mile, children half price. Check the fare before you book.',
    }
    return { provider: this.meta, quote }
  }
}

class ManualFlightProvider implements FlightProvider {
  readonly meta = meta('manual-flights', 'flights', 'manual', 'Type the fare you have found.')
  async quote(): Promise<ProviderResult> {
    return unavailable(this.meta, 'No flight prices yet. Add the fare yourself.')
  }
}

class ManualFerryProvider implements FerryProvider {
  readonly meta = meta('manual-ferries', 'ferries', 'manual', 'Type the crossing price you have found.')
  async quote(): Promise<ProviderResult> {
    return unavailable(this.meta, 'No ferry prices yet. Add the crossing yourself.')
  }
}

class ManualStayProvider implements StayProvider {
  readonly meta = meta('manual-stays', 'stays', 'manual', 'Type the nightly price you have found.')
  async quote(): Promise<ProviderResult> {
    return unavailable(this.meta, 'No live room prices. Add an estimate per night yourself.')
  }
}

/** Ticket prices come from the catalogue's editorial estimates, where there is one. */
class CatalogueTicketProvider implements TicketProvider {
  readonly meta = meta('catalogue-tickets', 'tickets', 'estimate', 'Editorial estimate. Check the official site.')

  async quote(query: Parameters<TicketProvider['quote']>[0]): Promise<ProviderResult> {
    const item = CATALOGUE.find((entry) => entry.id === query.experienceId)
    if (!item || item.adultTicketPence == null) {
      return unavailable(this.meta, 'No ticket price yet. Add it yourself.')
    }
    const input = {
      party: query.party,
      nights: 0,
      transport: 'walk_or_local' as const,
      distanceIsReturn: false,
      distanceMiles: null,
      routeSource: 'manual' as const,
      fuelType: 'petrol' as const,
      imperialMpg: null,
      kwhPer100km: null,
      fuelPricePencePerLitre: null,
      electricityPricePencePerKwh: null,
      vehicles: 1,
      parkingPence: null,
      tollsPence: null,
      adultTicketPence: item.adultTicketPence,
      childTicketPence: item.childTicketPence,
      ageRules: item.ageRules,
      foodMode: 'skip' as const,
      foodPencePerPersonPerDay: null,
      foodGroupTotalPence: null,
      rooms: null,
      accommodationPencePerNight: null,
      fieldStatus: { tickets: 'estimated' as const },
    }
    const ticketLine = calculateCost(input).lines.find((line) => line.key === 'tickets')
    if (!ticketLine || ticketLine.lowPence == null || ticketLine.highPence == null) {
      return unavailable(this.meta, 'No ticket price yet. Add it yourself.')
    }
    return {
      provider: this.meta,
      quote: {
        lowPence: ticketLine.lowPence,
        highPence: ticketLine.highPence,
        status: 'estimated',
        source: this.meta.id,
        checkedAt: now(),
        note: item.priceNote,
      },
    }
  }
}

/**
 * Lists the catalogue's own recurring and permanent events. It has no fixed-date listings
 * because there is no events feed. It does not invent dates.
 */
class CatalogueEventProvider implements EventProvider {
  readonly meta = meta('catalogue-events', 'events', 'estimate', 'FIBI picks. Not a live events feed.')

  async list(query: Parameters<EventProvider['list']>[0]): Promise<ProviderResult<EventListing[]>> {
    const kinds = new Set(['event', 'festival', 'concert', 'sport'])
    const listings: EventListing[] = CATALOGUE.filter(
      (item) =>
        item.schedule.type === 'fixed' &&
        kinds.has(item.category) &&
        (query.categories.length === 0 || query.categories.includes(item.category))
    ).map((item) => ({
      id: item.id,
      title: item.title,
      startDate: item.schedule.type === 'fixed' ? item.schedule.start : '',
      endDate: item.schedule.type === 'fixed' ? item.schedule.end : null,
      where: item.where,
      fromPence: item.adultTicketPence,
      url: item.officialUrl,
    }))
    return {
      provider: this.meta,
      quote: listings,
      reason: listings.length === 0 ? 'No dated events yet. There is no events feed connected.' : undefined,
    }
  }
}

class EstimateSeasonalProvider implements SeasonalProvider {
  readonly meta = meta('estimate-seasonal', 'seasonal', 'estimate', 'A typical rise for school holidays.')

  stayMultiplier(month: number | null) {
    const multiplier = seasonMultiplier(month)
    return {
      multiplier,
      note: multiplier > 1 ? 'Stays cost more in school holidays, so the room price is raised.' : null,
    }
  }
}

/** No partner yet. Links go out unchanged, with nothing to disclose. */
class NoAffiliateProvider implements AffiliateProvider {
  readonly meta = meta('no-affiliate', 'affiliate', 'unavailable', 'No affiliate partner connected.')
  link(url: string) {
    return { url, disclosure: null }
  }
}

function pick<K extends ProviderKind>(kind: K, fallback: ProviderRegistry[K], env: Env): ProviderRegistry[K] {
  const live = LIVE_ADAPTERS[kind] as ProviderRegistry[K] | undefined
  if (live && liveRequested(kind, env)) return live
  return fallback
}

export function createProviders(env: Env = process.env): ProviderRegistry {
  return {
    flights: pick('flights', new ManualFlightProvider(), env),
    rail: pick('rail', new EstimateRailProvider(), env),
    ferries: pick('ferries', new ManualFerryProvider(), env),
    stays: pick('stays', new ManualStayProvider(), env),
    tickets: pick('tickets', new CatalogueTicketProvider(), env),
    events: pick('events', new CatalogueEventProvider(), env),
    seasonal: pick('seasonal', new EstimateSeasonalProvider(), env),
    affiliate: pick('affiliate', new NoAffiliateProvider(), env),
  }
}

/** One line per kind, for the docs and for checks. */
export function describeProviders(env: Env = process.env): ProviderMeta[] {
  const providers = createProviders(env)
  return KINDS.map((kind) => providers[kind].meta)
}
