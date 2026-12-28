/**
 * Safe post-login redirect helpers.
 * Only allow relative same-origin paths (block open redirects).
 */

const REDIRECT_BASE = 'https://fibi.invalid'

export function safeRedirectPath(raw: string | null | undefined): string | null {
  if (!raw) return null
  let path = raw.trim()
  try {
    path = decodeURIComponent(path)
  } catch {
    // already decoded or malformed — use as-is
  }
  if (!path.startsWith('/') || path.startsWith('//')) return null
  if (path.includes('://')) return null
  // Browsers read backslashes as slashes and drop tabs and newlines.
  if (/[\\\p{Cc}]/u.test(path)) return null
  try {
    const resolved = new URL(path, REDIRECT_BASE)
    if (resolved.origin !== REDIRECT_BASE) return null
    // Dot segments must not normalise into a protocol-relative path.
    if (resolved.pathname.startsWith('//')) return null
  } catch {
    return null
  }
  return path
}

/** Build path + query for redirect= (e.g. /add?url=…). */
export function intendedPathFromLocation(pathname: string, search: string): string {
  const q = search.startsWith('?') ? search.slice(1) : search
  return q ? `${pathname}?${q}` : pathname
}

/** On a public board, send auth back to that board so it is added after sign-in. */
export function publicAuthHref(
  target: '/login' | '/signup',
  pathname: string | null | undefined,
  redirect?: string | null
): string {
  const next = safeRedirectPath(redirect)
  if (next) return `${target}?redirect=${encodeURIComponent(next)}`
  const match = pathname?.match(/^\/board\/([^/]+)\/?$/)
  if (!match) return target
  let slug = match[1]
  try {
    slug = decodeURIComponent(slug)
  } catch {
    // keep the raw slug
  }
  return `${target}?redirect=${encodeURIComponent(`/board/${slug}?save=1`)}`
}

export const REDIRECT_COOKIE = 'redirect_after_login'
/** 24h — long enough for email confirmation / magic-link opens. */
export const REDIRECT_COOKIE_MAX_AGE = 60 * 60 * 24

export function setRedirectCookie(path: string): void {
  if (typeof document === 'undefined') return
  const safe = safeRedirectPath(path)
  if (!safe) return
  document.cookie = `${REDIRECT_COOKIE}=${encodeURIComponent(safe)}; path=/; max-age=${REDIRECT_COOKIE_MAX_AGE}; samesite=lax`
}

export function clearRedirectCookie(): void {
  if (typeof document === 'undefined') return
  document.cookie = `${REDIRECT_COOKIE}=; path=/; max-age=0; samesite=lax`
}
