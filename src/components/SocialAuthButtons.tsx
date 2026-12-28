'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getSiteUrl } from '@/lib/utils'
import { safeRedirectPath } from '@/lib/auth-redirect'
import {
  createNonce,
  googleClientId,
  storeGoogleSignInCookies,
  usesGoogleButton,
} from '@/lib/google-sign-in'

const GOOGLE_SCRIPT_URL = 'https://accounts.google.com/gsi/client'

type GoogleIdentity = {
  initialize: (config: {
    client_id: string
    ux_mode: 'redirect'
    login_uri: string
    nonce: string
    auto_select: boolean
  }) => void
  renderButton: (
    parent: HTMLElement,
    options: {
      type: 'standard'
      theme: 'outline'
      size: 'large'
      text: 'continue_with'
      shape: 'pill'
      width: number
      state?: string
      click_listener?: () => void
    }
  ) => void
}

type GoogleSession = { identity: GoogleIdentity; nonce: string }

let googleSession: Promise<GoogleSession> | null = null

function loadGoogleIdentity(): Promise<GoogleIdentity> {
  const read = () =>
    (window.google as unknown as { accounts?: { id?: GoogleIdentity } } | undefined)?.accounts?.id
  const existing = read()
  if (existing) return Promise.resolve(existing)

  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      script.remove()
      reject(new Error('Google sign-in did not load'))
    }
    const timer = window.setTimeout(fail, 8000)
    script.src = GOOGLE_SCRIPT_URL
    script.async = true
    script.onload = () => {
      window.clearTimeout(timer)
      const identity = read()
      if (identity) resolve(identity)
      else fail()
    }
    script.onerror = () => {
      window.clearTimeout(timer)
      fail()
    }
    document.head.appendChild(script)
  })
}

/** Google asks for initialize to run once per page. */
function startGoogleSession(clientId: string): Promise<GoogleSession> {
  googleSession ??= (async () => {
    const [identity, { nonce, hashedNonce }] = await Promise.all([loadGoogleIdentity(), createNonce()])
    identity.initialize({
      client_id: clientId,
      ux_mode: 'redirect',
      login_uri: `${window.location.origin}/auth/callback`,
      nonce: hashedNonce,
      auto_select: false,
    })
    return { identity, nonce }
  })().catch((err) => {
    googleSession = null
    throw err
  })
  return googleSession
}

type SocialAuthButtonsProps = {
  disabled?: boolean
  onError?: (message: string) => void
  /** Post-auth path including query (e.g. /add?url=… or /share/itinerary/…). */
  redirectPath?: string | null
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  )
}

function buildCallbackUrl(redirectPath?: string | null): string {
  const siteUrl = getSiteUrl()
  const safe = safeRedirectPath(redirectPath ?? null)
  if (!safe) return `${siteUrl}/auth/callback`
  return `${siteUrl}/auth/callback?next=${encodeURIComponent(safe)}`
}

export default function SocialAuthButtons({
  disabled,
  onError,
  redirectPath,
}: SocialAuthButtonsProps) {
  const [loadingProvider, setLoadingProvider] = useState<'google' | null>(null)
  const [googleButton, setGoogleButton] = useState<'loading' | 'ready' | 'fallback'>(() =>
    typeof window !== 'undefined' && !usesGoogleButton(window.location.origin) ? 'fallback' : 'loading'
  )
  const containerRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLDivElement>(null)
  const nextPath = safeRedirectPath(redirectPath ?? null)

  useEffect(() => {
    const clientId = googleClientId()
    if (!clientId || !usesGoogleButton(window.location.origin)) {
      setGoogleButton('fallback')
      return
    }

    let cancelled = false
    let remember: (() => void) | null = null
    const onPageShow = () => remember?.()
    window.addEventListener('pageshow', onPageShow)
    startGoogleSession(clientId)
      .then(({ identity, nonce }) => {
        const container = containerRef.current
        const target = buttonRef.current
        if (cancelled || !container || !target) return
        remember = () => storeGoogleSignInCookies(nonce, nextPath)
        remember()
        target.replaceChildren()
        identity.renderButton(target, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          width: Math.max(200, Math.min(400, Math.floor(container.clientWidth))),
          state: nextPath ?? undefined,
          click_listener: remember,
        })
        setGoogleButton('ready')
      })
      .catch((err) => {
        console.error(err)
        if (!cancelled) setGoogleButton('fallback')
      })

    return () => {
      cancelled = true
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [nextPath])

  const signInWithProvider = async (provider: 'google') => {
    setLoadingProvider(provider)
    onError?.('')

    try {
      const supabase = createClient()
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: buildCallbackUrl(redirectPath),
          queryParams: { prompt: 'select_account' },
        },
      })

      if (error) {
        onError?.(error.message || "That didn't work. Try again.")
        setLoadingProvider(null)
      }
      // On success the browser redirects away; keep button in loading state
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "That didn't work. Try again."
      onError?.(message)
      setLoadingProvider(null)
    }
  }

  const busy = disabled || loadingProvider !== null

  if (googleButton !== 'fallback') {
    return (
      <div
        ref={containerRef}
        className={`flex min-h-10 w-full items-center justify-center ${busy ? 'pointer-events-none opacity-50' : ''}`}
        style={{ colorScheme: 'light' }}
        aria-busy={googleButton === 'loading'}
        inert={busy || undefined}
      >
        {googleButton === 'loading' && (
          <span className="text-sm text-gray-500">Loading Google…</span>
        )}
        <div ref={buttonRef} />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => signInWithProvider('google')}
        disabled={busy}
        className="w-full flex items-center justify-center gap-3 bg-white text-gray-900 border border-gray-300 py-3 px-4 rounded-lg font-medium hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-sky-400 focus:ring-offset-2"
      >
        <GoogleIcon className="w-5 h-5 shrink-0" />
        {loadingProvider === 'google' ? 'Opening Google…' : 'Continue with Google'}
      </button>
    </div>
  )
}
