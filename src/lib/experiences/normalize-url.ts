const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'twclid',
  'ttclid',
  'igshid',
  'igsh',
  'mc_cid',
  'mc_eid',
  'si',
  'feature',
  'ref_src',
  'ref_url',
])

const SOCIAL_HOST_PATTERNS = [
  /(^|\.)tiktok\.com$/i,
  /(^|\.)vm\.tiktok\.com$/i,
  /(^|\.)instagram\.com$/i,
  /(^|\.)instagr\.am$/i,
  /(^|\.)facebook\.com$/i,
  /(^|\.)fb\.watch$/i,
  /(^|\.)m\.facebook\.com$/i,
  /(^|\.)youtube\.com$/i,
  /(^|\.)youtu\.be$/i,
  /(^|\.)pinterest\.[a-z.]+$/i,
  /(^|\.)pin\.it$/i,
  /(^|\.)reddit\.com$/i,
  /(^|\.)redd\.it$/i,
  /(^|\.)twitter\.com$/i,
  /(^|\.)x\.com$/i,
  /(^|\.)threads\.net$/i,
]

const SOCIAL_CDN_HOST_PATTERNS = [
  /tiktokcdn/i,
  /cdninstagram\.com$/i,
  /fbcdn\.net$/i,
  /pinimg\.com$/i,
  /ytimg\.com$/i,
]

export function isSocialPlatformUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false
  try {
    const parsed = new URL(rawUrl.trim())
    const host = parsed.hostname.toLowerCase()
    return SOCIAL_HOST_PATTERNS.some((re) => re.test(host))
  } catch {
    return false
  }
}

export function isUnlicensedSocialCdnUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false
  try {
    const parsed = new URL(rawUrl.trim())
    const host = parsed.hostname.toLowerCase()
    return SOCIAL_CDN_HOST_PATTERNS.some((re) => re.test(host))
  } catch {
    return false
  }
}

/**
 * Purely syntactic URL normalisation for official venue and event links.
 * Makes zero network calls (SSRF-safe). Returns null for invalid URLs or social post links.
 */
export function normalizeOfficialUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    if (isSocialPlatformUrl(trimmed)) return null

    const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
    if (!host) return null

    // Strip hash fragments and known tracking parameters; keep meaningful IDs (e.g. ?event=123).
    const keptEntries: Array<[string, string]> = []
    parsed.searchParams.forEach((value, key) => {
      const lowerKey = key.toLowerCase()
      if (lowerKey.startsWith('utm_')) return
      if (TRACKING_PARAMS.has(lowerKey)) return
      keptEntries.push([key, value])
    })
    keptEntries.sort(([a], [b]) => a.localeCompare(b))

    let pathname = parsed.pathname.replace(/\/{2,}/g, '/')
    if (pathname.length > 1 && pathname.endsWith('/')) {
      pathname = pathname.slice(0, -1)
    }
    if (pathname === '/') pathname = ''

    const qs = new URLSearchParams()
    for (const [k, v] of keptEntries) qs.append(k, v)
    const queryStr = qs.toString() ? `?${qs.toString()}` : ''
    const portStr =
      parsed.port && parsed.port !== '80' && parsed.port !== '443' ? `:${parsed.port}` : ''

    return `https://${host}${portStr}${pathname}${queryStr}`
  } catch {
    return null
  }
}
