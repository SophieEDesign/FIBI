import { toCsv } from '@/lib/csv'
import { planTypeLabel } from '@/lib/trip-board-meta'
import type { Itinerary, SavedItem } from '@/types/database'

export function accountError(error: string, status: number, headers?: HeadersInit): Response {
  return Response.json({ error }, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } })
}

/** False when a browser sent this request from another site. */
export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none') return false
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || new URL(request.url).host
    return new URL(origin).host === host
  } catch {
    return false
  }
}


export async function loadOwnedRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize = 500
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if (!data || data.length < pageSize) return rows
  }
}

export function buildAccountExport(userId: string, items: SavedItem[], plans: Itinerary[]) {
  const ownPlans = plans.filter((plan) => plan.user_id === userId)
  const planIds = new Set(ownPlans.map((plan) => plan.id))
  return {
    exported_at: new Date().toISOString(),
    plans: ownPlans.map((plan) => ({
      id: plan.id,
      name: plan.name,
      type: planTypeLabel(plan),
      start_date: plan.start_date,
      end_date: plan.end_date,
      notes: plan.notes ?? null,
      public_description: plan.public_description ?? null,
      cover_image_url: plan.cover_image_url ?? null,
      created_at: plan.created_at,
    })),
    saved_places: items
      .filter((item) => item.user_id === userId)
      .map((item) => ({
        id: item.id,
        title: item.title,
        url: item.url,
        platform: item.platform,
        description: item.description,
        notes: item.notes,
        category: item.category,
        experience_kind: item.experience_kind ?? null,
        place_name: item.place_name,
        venue_name: item.venue_name ?? null,
        address: item.formatted_address,
        city: item.location_city,
        country: item.location_country,
        latitude: item.latitude,
        longitude: item.longitude,
        official_url: item.official_url ?? null,
        image_url: item.screenshot_url || item.thumbnail_url,
        favourite: item.liked ?? false,
        planned: item.planned ?? false,
        visited: item.visited ?? false,
        planned_date: item.planned_date,
        event_start_date: item.event_start_date ?? null,
        event_end_date: item.event_end_date ?? null,
        pricing_notes: item.pricing_notes ?? null,
        plan_id: item.itinerary_id && planIds.has(item.itinerary_id) ? item.itinerary_id : null,
        plan_position: item.trip_position,
        saved_at: item.created_at,
      })),
  }
}

export function accountExportCsv(data: ReturnType<typeof buildAccountExport>): string {
  const plans = new Map(data.plans.map((plan) => [plan.id, plan]))
  const used = new Set<string>()
  const placeColumns = [
    'title',
    'url',
    'platform',
    'place_name',
    'address',
    'city',
    'country',
    'latitude',
    'longitude',
    'category',
    'description',
    'notes',
    'favourite',
    'planned',
    'visited',
    'planned_date',
    'saved_at',
  ] as const
  const planCells = (plan?: (typeof data.plans)[number]) => [
    plan?.name,
    plan?.type,
    plan?.start_date,
    plan?.end_date,
    plan?.notes,
  ]
  const rows: unknown[][] = data.saved_places.map((place) => {
    if (place.plan_id) used.add(place.plan_id)
    return [...placeColumns.map((column) => place[column]), ...planCells(place.plan_id ? plans.get(place.plan_id) : undefined)]
  })
  for (const plan of data.plans) {
    if (!used.has(plan.id)) rows.push([...placeColumns.map(() => ''), ...planCells(plan)])
  }
  return toCsv([...placeColumns, 'plan', 'plan_type', 'plan_start', 'plan_end', 'plan_notes'], rows)
}
