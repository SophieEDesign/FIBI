/**
 * Provider contracts for prices FIBI does not own: fares, stays, tickets, events.
 *
 * STATUS: SCAFFOLDING. These are the shapes a future live integration must fill in.
 * Nothing here calls the network. No provider returns `live` today, and none may
 * until access, caching rules and any affiliate terms are confirmed. See docs/FIBI-PROVIDERS.md.
 */
import type { PriceStatus, TransportMode } from '@/lib/costing/types'

export type ProviderKind =
  | 'flights'
  | 'rail'
  | 'ferries'
  | 'stays'
  | 'tickets'
  | 'events'
  | 'seasonal'
  | 'affiliate'

/**
 * How a provider is wired up.
 * - live:        returns prices from a booking or fare source. Nothing does yet.
 * - estimate:    returns a typical figure, labelled as one.
 * - manual:      returns nothing and asks the person to type the figure.
 * - unavailable: not offered here. The cost line stays "not priced yet".
 */
export type ProviderMode = 'live' | 'estimate' | 'manual' | 'unavailable'

export interface ProviderMeta {
  id: string
  kind: ProviderKind
  mode: ProviderMode
  /** Plain words shown beside any figure it supplies. */
  label: string
}

export interface PriceQuote {
  /** Whole pence, a range. Never a bare zero standing in for "unknown". */
  lowPence: number
  highPence: number
  status: PriceStatus
  source: string
  checkedAt: string
  note?: string
}

/** What a provider hands back. `quote` is null when it has nothing honest to say. */
export interface ProviderResult<T = PriceQuote> {
  provider: ProviderMeta
  quote: T | null
  reason?: string
}

export interface LatLng {
  lat: number
  lng: number
}

export interface Party {
  adults: number
  childAges: number[]
}

export interface JourneyQuery {
  from: LatLng
  to: LatLng
  /** ISO date, or null when flexible. */
  date: string | null
  party: Party
  returnTrip: boolean
}

export interface StayQuery {
  where: LatLng
  nights: number
  month: number | null
  party: Party
}

export interface TicketQuery {
  experienceId: string
  party: Party
  date: string | null
}

export interface EventQuery {
  near: LatLng | null
  from: string | null
  to: string | null
  categories: string[]
}

export interface EventListing {
  id: string
  title: string
  startDate: string
  endDate: string | null
  where: string
  /** Lowest advertised ticket price, or null when the source does not say. */
  fromPence: number | null
  url: string
}

export interface FlightProvider {
  readonly meta: ProviderMeta
  quote(query: JourneyQuery): Promise<ProviderResult>
}

export interface RailProvider {
  readonly meta: ProviderMeta
  quote(query: JourneyQuery): Promise<ProviderResult>
}

export interface FerryProvider {
  readonly meta: ProviderMeta
  quote(query: JourneyQuery): Promise<ProviderResult>
}

export interface StayProvider {
  readonly meta: ProviderMeta
  quote(query: StayQuery): Promise<ProviderResult>
}

export interface TicketProvider {
  readonly meta: ProviderMeta
  quote(query: TicketQuery): Promise<ProviderResult>
}

export interface EventProvider {
  readonly meta: ProviderMeta
  list(query: EventQuery): Promise<ProviderResult<EventListing[]>>
}

export interface SeasonalProvider {
  readonly meta: ProviderMeta
  /** Multiplier for stay prices in a month. 1 means no change. */
  stayMultiplier(month: number | null): { multiplier: number; note: string | null }
}

export interface AffiliateProvider {
  readonly meta: ProviderMeta
  /**
   * Wrap an outbound link. A later partner would add its id server-side.
   * Must be disclosed to the person, and must never change how results are ranked.
   */
  link(url: string): { url: string; disclosure: string | null }
}

export interface ProviderRegistry {
  flights: FlightProvider
  rail: RailProvider
  ferries: FerryProvider
  stays: StayProvider
  tickets: TicketProvider
  events: EventProvider
  seasonal: SeasonalProvider
  affiliate: AffiliateProvider
}

/** The transport mode a journey provider covers. */
export const JOURNEY_MODE: Record<'flights' | 'rail' | 'ferries', TransportMode> = {
  flights: 'flight',
  rail: 'train',
  ferries: 'ferry',
}
