/**
 * SSRF protection: block URLs that could target internal/private networks,
 * including hop-by-hop redirect validation and DNS re-checks.
 *
 * Keep this module free of static `node:` imports so client components that
 * only need `isUrlSafeForFetch` (via persist-thumbnail helpers) can bundle it.
 */

/** Hostnames that should never be fetched (case-insensitive) */
const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata',
  'metadata.google.internal',
  'metadata.google.com',
  '169.254.169.254', // Cloud metadata
])

/** Regex for hostnames that resolve to internal services */
const BLOCKED_HOSTNAME_PATTERNS = [
  /\.local$/i,
  /\.internal$/i,
  /\.localhost$/i,
  /^127\./, // 127.0.0.0/8
  /^10\./, // 10.0.0.0/8
  /^172\.(1[6-9]|2[0-9]|3[0-1])\./, // 172.16.0.0/12
  /^192\.168\./, // 192.168.0.0/16
  /^169\.254\./, // 169.254.0.0/16 link-local
  /^0\./, // 0.0.0.0/8
  /^\[::1\]$/, // IPv6 loopback
  /^\[0*:1\]$/,
  /^\[fe80:/i, // IPv6 link-local
  /^\[fc00:/i, // IPv6 unique local
  /^\[fd00:/i,
]

function stripBrackets(hostname: string): string {
  if (hostname.startsWith('[') && hostname.endsWith(']')) {
    return hostname.slice(1, -1)
  }
  return hostname
}

/** 4 = IPv4, 6 = IPv6, 0 = not an IP literal */
function detectIpVersion(host: string): 0 | 4 | 6 {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split('.').map((p) => Number(p))
    if (parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) return 4
  }
  // Loose IPv6 detection (enough for URL hostnames)
  if (host.includes(':') && /^[0-9a-f:.]+$/i.test(host)) return 6
  return 0
}

/** True when an IPv4 address is private, loopback, link-local, or otherwise unsafe. */
export function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p))
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true
  }
  const [a, b] = parts
  if (a === 0) return true // 0.0.0.0/8
  if (a === 10) return true // 10.0.0.0/8
  if (a === 127) return true // 127.0.0.0/8
  if (a === 169 && b === 254) return true // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true // 172.16.0.0/12
  if (a === 192 && b === 168) return true // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true // CGNAT 100.64.0.0/10
  if (a >= 224) return true // multicast / reserved
  return false
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase()
  if (normalized === '::1' || normalized === '::') return true
  if (normalized.startsWith('fe80:')) return true // link-local
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true // ULA
  // IPv4-mapped IPv6
  const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)
  if (mapped) return isPrivateOrReservedIpv4(mapped[1])
  const mappedHex = normalized.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i)
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16)
    const lo = parseInt(mappedHex[2], 16)
    const a = (hi >> 8) & 0xff
    const b = hi & 0xff
    const c = (lo >> 8) & 0xff
    const d = lo & 0xff
    return isPrivateOrReservedIpv4(`${a}.${b}.${c}.${d}`)
  }
  return false
}

/**
 * Parse unusual IPv4 forms browsers/URL parsers may accept:
 * decimal (2130706433), octal (0177.0.0.1), hex (0x7f.0.0.1).
 */
export function parseWeirdIpv4(hostname: string): string | null {
  const host = stripBrackets(hostname).toLowerCase()

  // Pure decimal / hex / octal single-number form
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    let value: number
    if (host.startsWith('0x')) {
      value = Number.parseInt(host.slice(2), 16)
    } else if (host.startsWith('0') && host.length > 1 && /^[0-7]+$/.test(host)) {
      value = Number.parseInt(host, 8)
    } else {
      value = Number.parseInt(host, 10)
    }
    if (!Number.isFinite(value) || value < 0 || value > 0xffffffff) return null
    return [
      (value >>> 24) & 0xff,
      (value >>> 16) & 0xff,
      (value >>> 8) & 0xff,
      value & 0xff,
    ].join('.')
  }

  // Dotted forms that may mix octal/hex
  if (!host.includes('.')) return null
  const labels = host.split('.')
  if (labels.length !== 4) return null

  const octets: number[] = []
  for (const label of labels) {
    if (!/^(0x[0-9a-f]+|[0-9]+)$/i.test(label)) return null
    let n: number
    if (label.toLowerCase().startsWith('0x')) {
      n = Number.parseInt(label.slice(2), 16)
    } else if (label.startsWith('0') && label.length > 1 && /^[0-7]+$/.test(label)) {
      n = Number.parseInt(label, 8)
    } else {
      n = Number.parseInt(label, 10)
    }
    if (!Number.isFinite(n) || n < 0 || n > 255) return null
    octets.push(n)
  }
  return octets.join('.')
}

function isBlockedIpLiteral(hostname: string): boolean {
  const host = stripBrackets(hostname)
  const ipVersion = detectIpVersion(host)
  if (ipVersion === 4) return isPrivateOrReservedIpv4(host)
  if (ipVersion === 6) return isPrivateOrReservedIpv6(host)

  const weird = parseWeirdIpv4(hostname)
  if (weird) return isPrivateOrReservedIpv4(weird)
  return false
}

/**
 * Exact or DNS-suffix host allowlist (blocks `tiktok.com.evil.com`).
 * `allowed` entries may be bare domains (`tiktok.com`) or multi-label suffixes
 * (`tiktokcdn.com`).
 */
export function hostnameAllowedBySuffix(hostname: string, allowed: readonly string[]): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  return allowed.some((entry) => {
    const needle = entry.toLowerCase().replace(/^\./, '')
    return host === needle || host.endsWith(`.${needle}`)
  })
}

/**
 * Returns true if the URL is safe to fetch (not targeting internal/private networks).
 * Synchronous hostname / literal checks only — pair with `assertUrlSafeToConnect`
 * before network I/O when DNS rebinding matters.
 */
export function isUrlSafeForFetch(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false
    }

    const hostname = parsed.hostname.toLowerCase()
    if (!hostname) return false

    // Reject credentials in URL (userinfo can confuse some parsers)
    if (parsed.username || parsed.password) return false

    if (BLOCKED_HOSTNAMES.has(hostname) || BLOCKED_HOSTNAMES.has(stripBrackets(hostname))) {
      return false
    }

    for (const pattern of BLOCKED_HOSTNAME_PATTERNS) {
      if (pattern.test(hostname)) {
        return false
      }
    }

    if (isBlockedIpLiteral(hostname)) {
      return false
    }

    // Block IPv4-mapped IPv6 that resolves to private (e.g. [::ffff:127.0.0.1])
    if (hostname.startsWith('[::ffff:')) {
      const match = hostname.match(/\[::ffff:(\d+\.\d+\.\d+\.\d+)\]/)
      if (match && isPrivateOrReservedIpv4(match[1])) {
        return false
      }
    }

    return true
  } catch {
    return false
  }
}

/** Resolve DNS and reject private/link-local answers (mitigates DNS rebinding). */
export async function assertUrlSafeToConnect(url: string): Promise<void> {
  if (!isUrlSafeForFetch(url)) {
    throw new Error('Blocked unsafe URL')
  }

  let hostname: string
  try {
    hostname = stripBrackets(new URL(url).hostname.toLowerCase())
  } catch {
    throw new Error('Blocked unsafe URL')
  }

  // Literal IPs already checked in isUrlSafeForFetch
  if (detectIpVersion(hostname) || parseWeirdIpv4(hostname)) {
    return
  }

  // Dynamic import keeps node:dns out of the client webpack graph.
  const { lookup } = await import('node:dns/promises')

  try {
    const results = await lookup(hostname, { all: true, verbatim: true })
    if (!results.length) {
      throw new Error('Blocked unsafe URL')
    }
    for (const result of results) {
      if (result.family === 4 && isPrivateOrReservedIpv4(result.address)) {
        throw new Error('Blocked unsafe resolved address')
      }
      if (result.family === 6 && isPrivateOrReservedIpv6(result.address)) {
        throw new Error('Blocked unsafe resolved address')
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Blocked')) {
      throw error
    }
    // DNS failure — treat as unsafe rather than connecting blindly
    throw new Error('Blocked unsafe URL')
  }
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])

/**
 * Fetch a remote URL while validating every redirect hop against SSRF checks
 * (hostname + DNS) before connecting to the next hop.
 */
export async function safeFetchWithRedirects(
  initialUrl: string,
  init?: Omit<RequestInit, 'redirect'> & { maxHops?: number }
): Promise<{ response: Response; finalUrl: string }> {
  const maxHops = init?.maxHops ?? 5
  let currentUrl = initialUrl

  for (let hop = 0; hop <= maxHops; hop++) {
    await assertUrlSafeToConnect(currentUrl)

    const { maxHops: _ignored, ...fetchInit } = init ?? {}
    const response = await fetch(currentUrl, {
      ...fetchInit,
      redirect: 'manual',
    })

    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get('location')
      try {
        await response.body?.cancel()
      } catch {
        // ignore body cancel errors
      }
      if (!location) {
        return { response, finalUrl: currentUrl }
      }
      const resolved = new URL(location, currentUrl).toString()
      currentUrl = resolved
      continue
    }

    return { response, finalUrl: currentUrl }
  }

  throw new Error('Too many redirects')
}
