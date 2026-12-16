/**
 * Server-only SSRF protection: DNS rebinding checks and safe fetch with redirect hops.
 *
 * Synchronous URL checks live in `ssrf-shared.ts` so client code never pulls in `node:dns`.
 */
import 'server-only'
import { lookup } from 'node:dns/promises'
import {
  detectIpVersion,
  isPrivateOrReservedIpv4,
  isPrivateOrReservedIpv6,
  isUrlSafeForFetch,
  parseWeirdIpv4,
  stripBrackets,
} from '@/lib/ssrf-shared'

export {
  hostnameAllowedBySuffix,
  isPrivateOrReservedIpv4,
  isUrlSafeForFetch,
  parseWeirdIpv4,
} from '@/lib/ssrf-shared'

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

export type SafeFetchInit = Omit<RequestInit, 'redirect'> & {
  maxHops?: number
  /** Extra per-hop check (e.g. CDN allowlist). Runs after SSRF assert. */
  isHopAllowed?: (url: string) => boolean
}

/**
 * Fetch a remote URL while validating every redirect hop against SSRF checks
 * (hostname + DNS) before connecting to the next hop.
 */
export async function safeFetchWithRedirects(
  initialUrl: string,
  init?: SafeFetchInit
): Promise<{ response: Response; finalUrl: string }> {
  const maxHops = init?.maxHops ?? 5
  const isHopAllowed = init?.isHopAllowed
  let currentUrl = initialUrl

  for (let hop = 0; hop <= maxHops; hop++) {
    await assertUrlSafeToConnect(currentUrl)
    if (isHopAllowed && !isHopAllowed(currentUrl)) {
      throw new Error('Blocked disallowed redirect hop')
    }

    const { maxHops: _ignored, isHopAllowed: _hop, ...fetchInit } = init ?? {}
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
