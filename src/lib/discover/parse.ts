import { poundsToPence } from '@/lib/costing/currency'
import { DEFAULT_VEHICLE, discover } from '@/lib/discover/afford'
import { locateOrigin } from '@/lib/discover/locate'
import {
  loadTravelProfileForDiscover,
  travelProfileOriginLabel,
} from '@/lib/discover/profile-origin'
import { parseSeason } from '@/lib/discover/seasons'
import { listPublishedCatalogueItems } from '@/lib/experiences/repository'
import {
  isExperienceCategory,
  type CatalogueItem,
  type DiscoverOriginSource,
  type DiscoverQuery,
  type DiscoverResponse,
  type ExperienceCategory,
  type VehicleInput,
} from '@/lib/discover/types'
import type { TravelProfile } from '@/lib/travel-profile'

type Params = Record<string, string | string[] | undefined> | URLSearchParams

function get(params: Params, key: string): string | undefined {
  if (params instanceof URLSearchParams) return params.get(key) ?? undefined
  const value = params[key]
  return Array.isArray(value) ? value[0] : value
}

function getAll(params: Params, key: string): string[] {
  if (params instanceof URLSearchParams) return params.getAll(key)
  const value = params[key]
  if (value == null) return []
  return Array.isArray(value) ? value : [value]
}

function wholeNumber(raw: string | undefined, min: number, max: number, fallback: number): number {
  if (raw == null || raw.trim() === '') return fallback
  const n = Number(raw)
  if (!Number.isInteger(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function hasParam(params: Params, key: string): boolean {
  const raw = get(params, key)
  return raw != null && raw.trim() !== ''
}

/** "5,8" or "5 8" into [5, 8]. Ages only, never names. */
export function parseChildAges(raw: string | undefined): number[] {
  if (!raw) return []
  return raw
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((part) => Number(part))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 17)
    .slice(0, 12)
}

/** Accepts "2026-08", "8" or "any". */
export function parseMonth(raw: string | undefined): number | null {
  if (!raw || raw === 'any') return null
  const m = /^(\d{4})-(\d{2})$/.exec(raw)
  const n = m ? Number(m[2]) : Number(raw)
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null
}

function vehicleFromProfile(profile: TravelProfile): VehicleInput | undefined {
  const mpg = profile.vehicleMpg
  const fuel = profile.fuelPricePencePerLitre
  if (mpg == null || !(mpg > 0) || fuel == null || !(fuel > 0)) return undefined
  return {
    fuelType: profile.vehicleFuelType,
    imperialMpg: Math.min(200, mpg),
    fuelPricePencePerLitre: Math.min(500, Math.round(fuel)),
  }
}

/**
 * Resolve the starting point.
 * A typed `from` always wins. Otherwise use the travel profile home when available.
 */
async function resolveOrigin(
  from: string,
  profile: TravelProfile | null
): Promise<{
  origin: DiscoverQuery['origin']
  originLabel: string
  originSource: DiscoverOriginSource | null
}> {
  if (from) {
    const located = await locateOrigin(from)
    return {
      origin: located ? { lat: located.lat, lng: located.lng } : null,
      originLabel: located?.label ?? from,
      originSource: located ? 'typed' : null,
    }
  }

  if (!profile) {
    return { origin: null, originLabel: '', originSource: null }
  }

  const label = travelProfileOriginLabel(profile)
  if (
    profile.originLatitude != null &&
    profile.originLongitude != null &&
    Number.isFinite(profile.originLatitude) &&
    Number.isFinite(profile.originLongitude)
  ) {
    return {
      origin: { lat: profile.originLatitude, lng: profile.originLongitude },
      originLabel: label ?? 'Home',
      originSource: 'profile',
    }
  }

  if (!label) {
    return { origin: null, originLabel: '', originSource: null }
  }

  const located = await locateOrigin(label)
  return {
    origin: located ? { lat: located.lat, lng: located.lng } : null,
    originLabel: located?.label ?? label,
    originSource: located ? 'profile' : null,
  }
}

/** Reads search-box fields, locates the starting point, and returns a query ready for `discover`. */
export async function parseDiscoverQuery(params: Params): Promise<DiscoverQuery> {
  const from = (get(params, 'from') ?? '').trim()
  const profile = await loadTravelProfileForDiscover()
  const { origin, originLabel, originSource } = await resolveOrigin(from, from ? null : profile)

  const rawBudget = get(params, 'budget')
  let budgetPence: number | null = null
  if (rawBudget && rawBudget.trim() !== '') {
    const pence = poundsToPence(rawBudget.replace(/[£,\s]/g, ''))
    budgetPence = typeof pence === 'number' && pence > 0 ? pence : null
  }

  const categories = getAll(params, 'category')
    .flatMap((value) => value.split(','))
    .filter(isExperienceCategory) as ExperienceCategory[]

  const stayRaw = get(params, 'stay')
  const stay = stayRaw === 'day' || stayRaw === 'overnight' ? stayRaw : 'any'

  const rawMiles = get(params, 'miles')
  const rawHours = get(params, 'hours')
  const maxMiles = rawMiles && Number(rawMiles) > 0 ? Math.min(2000, Number(rawMiles)) : null
  const maxMinutes = rawHours && Number(rawHours) > 0 ? Math.min(24, Number(rawHours)) * 60 : null

  const mpg = Number(get(params, 'mpg'))
  const fuelPence = Number(get(params, 'fuel'))
  let vehicle: VehicleInput | undefined =
    mpg > 0 && fuelPence > 0
      ? { ...DEFAULT_VEHICLE, imperialMpg: Math.min(200, mpg), fuelPricePencePerLitre: Math.min(500, Math.round(fuelPence)) }
      : undefined
  if (!vehicle && profile) {
    vehicle = vehicleFromProfile(profile)
  }

  const textQuery = (get(params, 'q') ?? '').trim().slice(0, 80) || null

  const adults = hasParam(params, 'adults')
    ? wholeNumber(get(params, 'adults'), 0, 30, 2)
    : (profile?.adults ?? 2)
  const childAges = hasParam(params, 'children')
    ? parseChildAges(get(params, 'children'))
    : (profile?.childAges ?? [])

  return {
    origin,
    originLabel,
    originSource,
    adults,
    childAges,
    budgetPence,
    categories,
    stay,
    season: parseSeason(get(params, 'season')),
    maxMiles,
    maxMinutes,
    month: parseMonth(get(params, 'when')),
    textQuery,
    free: get(params, 'free') === '1',
    family: get(params, 'family') === '1',
    adultsOnly: get(params, 'adults_only') === '1',
    place: (get(params, 'place') ?? '').trim().slice(0, 60) || null,
    vehicle,
  }
}

export async function runDiscover(
  params: Params,
  options: { withCatalogue?: boolean } = {}
): Promise<DiscoverResponse & { fromGiven: boolean; catalogue?: CatalogueItem[] }> {
  const [query, catalogue] = await Promise.all([
    parseDiscoverQuery(params),
    listPublishedCatalogueItems(),
  ])
  if (query.adults + query.childAges.length < 1) query.adults = 1
  return {
    ...discover(query, catalogue),
    fromGiven: Boolean(get(params, 'from')?.trim()),
    ...(options.withCatalogue ? { catalogue } : {}),
  }
}
