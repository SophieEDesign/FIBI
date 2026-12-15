/**
 * Simple in-memory rate limit + short TTL cache for AI enrich.
 * Fine for single-instance / Fluid; not a distributed lock.
 */

const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 20
const CACHE_TTL_MS = 10 * 60_000
const CACHE_MAX = 200

const hits = new Map<string, number[]>()
const cache = new Map<string, { expires: number; body: string }>()

export function allowEnrichRequest(key: string): boolean {
  const now = Date.now()
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS)
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(key, recent)
    return false
  }
  recent.push(now)
  hits.set(key, recent)
  return true
}

export function cacheKeyForEnrich(input: {
  url: string
  title: string | null
  description: string | null
  multiPlace?: boolean
}): string {
  return JSON.stringify({
    u: input.url.trim().toLowerCase(),
    t: (input.title || '').slice(0, 120),
    d: (input.description || '').slice(0, 240),
    m: Boolean(input.multiPlace),
  })
}

export function getCachedEnrich(key: string): unknown | null {
  const row = cache.get(key)
  if (!row) return null
  if (Date.now() > row.expires) {
    cache.delete(key)
    return null
  }
  try {
    return JSON.parse(row.body)
  } catch {
    return null
  }
}

export function setCachedEnrich(key: string, value: unknown): void {
  if (cache.size >= CACHE_MAX) {
    const first = cache.keys().next().value
    if (first) cache.delete(first)
  }
  cache.set(key, { expires: Date.now() + CACHE_TTL_MS, body: JSON.stringify(value) })
}
