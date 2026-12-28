/**
 * Sign in with Google through Google's own button.
 * Google then shows fibi.world on its sign-in screen instead of the Supabase project address.
 */

const PRODUCTION_SUPABASE_HOST = 'yjvztlidisxkxkarjfce.supabase.co'
/** Public OAuth client ID. Must match the Google provider client ID in Supabase. */
const PRODUCTION_CLIENT_ID = '333090961338-2942op9ukflh4rf8pppet3pa56obgdr9.apps.googleusercontent.com'

/**
 * Origins registered on the Google OAuth client. Each one needs
 * `${origin}/auth/callback` listed under Authorized redirect URIs.
 */
const GOOGLE_BUTTON_ORIGINS = ['https://www.fibi.world']

export const GOOGLE_NONCE_COOKIE = 'fibi_google_nonce'
export const GOOGLE_NEXT_COOKIE = 'fibi_google_next'
export const GOOGLE_COOKIE_PATH = '/auth/callback'
const GOOGLE_COOKIE_MAX_AGE = 60 * 60

export function googleClientId(): string | null {
  const configured = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim()
  if (configured) return configured
  try {
    const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || '').host
    return host === PRODUCTION_SUPABASE_HOST ? PRODUCTION_CLIENT_ID : null
  } catch {
    return null
  }
}

export function usesGoogleButton(origin: string): boolean {
  return googleClientId() !== null && GOOGLE_BUTTON_ORIGINS.includes(origin)
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function hashNonce(nonce: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce))
  return toHex(new Uint8Array(digest))
}

export async function createNonce(): Promise<{ nonce: string; hashedNonce: string }> {
  const nonce = toHex(crypto.getRandomValues(new Uint8Array(32)))
  return { nonce, hashedNonce: await hashNonce(nonce) }
}

/** Google posts the credential back cross-site, so these cookies need SameSite=None. */
export function storeGoogleSignInCookies(nonce: string, next: string | null): void {
  const secure = window.location.protocol === 'https:'
  const attrs = `path=${GOOGLE_COOKIE_PATH}; ${secure ? 'samesite=none; secure' : 'samesite=lax'}`
  document.cookie = `${GOOGLE_NONCE_COOKIE}=${nonce}; max-age=${GOOGLE_COOKIE_MAX_AGE}; ${attrs}`
  document.cookie = next
    ? `${GOOGLE_NEXT_COOKIE}=${encodeURIComponent(next)}; max-age=${GOOGLE_COOKIE_MAX_AGE}; ${attrs}`
    : `${GOOGLE_NEXT_COOKIE}=; max-age=0; ${attrs}`
}

function readIdTokenClaims(token: string): { nonce?: unknown; aud?: unknown } | null {
  const part = token.split('.')[1]
  if (!part) return null
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return null
  }
}

/**
 * Checks that this browser started the sign-in. Supabase verifies the token signature.
 * The nonce cookie is what stops another site from signing someone into the wrong account.
 */
export async function isExpectedGoogleCredential(token: string, nonce: string | undefined): Promise<boolean> {
  const clientId = googleClientId()
  if (!token || !nonce || !clientId) return false
  const claims = readIdTokenClaims(token)
  if (!claims || claims.aud !== clientId) return false
  return claims.nonce === (await hashNonce(nonce))
}
