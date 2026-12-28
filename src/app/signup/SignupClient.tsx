'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import SocialAuthButtons from '@/components/SocialAuthButtons'
import { getGuideAttributionFromCookie } from '@/lib/guide-attribution'
import { safeRedirectPath, setRedirectCookie } from '@/lib/auth-redirect'
import { AnalyticsEvents, trackEvent } from '@/lib/analytics'
import { getSiteUrl } from '@/lib/utils'

// Explicit render URL: safe to load with defer/async; do not use turnstile.ready() with async load
const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

export default function SignupClient() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  const [turnstileReady, setTurnstileReady] = useState(false)
  const [marketingOptIn, setMarketingOptIn] = useState(false)
  const [magicLink, setMagicLink] = useState(false)
  const turnstileWidgetIdRef = useRef<string | null>(null)
  const turnstileContainerRef = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const searchParams = useSearchParams()

  const siteKey = typeof process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY === 'string'
    ? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
    : ''

  // Safely create Supabase client (for session check only)
  let supabase: ReturnType<typeof createClient> | null = null
  try {
    supabase = createClient()
  } catch (err: any) {
    console.error('Failed to create Supabase client:', err)
    if (typeof window !== 'undefined') {
      setError(`Configuration error: ${err.message || 'Missing Supabase credentials. Please check your environment variables.'}`)
      setCheckingAuth(false)
    }
  }

  const resetTurnstile = useCallback(() => {
    setTurnstileToken(null)
    const tw = typeof window !== 'undefined' ? (window as unknown as { turnstile?: { reset?: (id?: string) => void } }).turnstile : undefined
    if (tw?.reset && turnstileWidgetIdRef.current) {
      tw.reset(turnstileWidgetIdRef.current)
    }
  }, [])

  // Load Turnstile script
  useEffect(() => {
    if (!siteKey || typeof document === 'undefined') {
      setTurnstileReady(true)
      return
    }
    const existing = document.querySelector(`script[src="${TURNSTILE_SCRIPT_URL}"]`)
    if (existing) {
      setTurnstileReady(true)
      return
    }
    const script = document.createElement('script')
    script.src = TURNSTILE_SCRIPT_URL
    // Do not use async/defer: Cloudflare requires sync load when using turnstile.ready()
    script.onload = () => setTurnstileReady(true)
    document.head.appendChild(script)
  }, [siteKey])

  // Render Turnstile when script is ready and container is mounted. Do not use turnstile.ready()
  // when script is loaded dynamically (async); use turnstile.render() directly after script onload.
  useEffect(() => {
    if (!siteKey || !turnstileReady || typeof window === 'undefined') return
    const container = turnstileContainerRef.current
    if (!container || !container.isConnected) return
    const tw = (window as unknown as { turnstile?: { render: (el: HTMLElement, opts: { sitekey: string; callback: (token: string) => void }) => string; remove?: (id: string) => void } }).turnstile
    if (!tw || turnstileWidgetIdRef.current) return
    const widgetId = tw.render(container, {
      sitekey: siteKey,
      callback: (token: string) => setTurnstileToken(token),
    })
    turnstileWidgetIdRef.current = widgetId
    return () => {
      const id = turnstileWidgetIdRef.current
      if (id && tw.remove) {
        tw.remove(id)
        turnstileWidgetIdRef.current = null
      }
    }
  }, [siteKey, turnstileReady])

  // Check for error or success messages from URL params
  useEffect(() => {
    const errorParam = searchParams.get('error')
    const messageParam = searchParams.get('message')
    
    if (!checkingAuth) {
      if (errorParam === 'confirmation_failed') {
        setError('Email confirmation failed. Please try signing up again or contact support.')
      } else if (messageParam === 'confirmed') {
        setSuccessMessage('Your email has been confirmed! You can now log in.')
      }
    }
  }, [searchParams, checkingAuth])

  const redirectParam = safeRedirectPath(searchParams.get('redirect'))

  // Persist redirect in cookie so auth callback (e.g. email confirmation) can send user back
  useEffect(() => {
    if (redirectParam) setRedirectCookie(redirectParam)
  }, [redirectParam])

  // Check if user is already authenticated
  useEffect(() => {
    let isMounted = true

    const checkSession = async () => {
      if (!supabase) {
        if (isMounted) {
          setCheckingAuth(false)
          setError('Configuration error: Missing Supabase credentials. Please check your environment variables.')
        }
        return
      }

      try {
        const { data: { session } } = await supabase.auth.getSession()

        if (!isMounted) return

        if (session) {
          const isAnon = Boolean(
            (session.user as { is_anonymous?: boolean } | undefined)?.is_anonymous
          )
          if (isAnon) {
            setCheckingAuth(false)
          } else {
            router.replace(redirectParam || '/app')
          }
        } else {
          setCheckingAuth(false)
        }
      } catch (err: any) {
        if (!isMounted) return
        console.error('Error checking session:', err)
        setCheckingAuth(false)
      }
    }

    checkSession()

    return () => {
      isMounted = false
    }
  }, [router, redirectParam, supabase])

  const switchMode = (useMagicLink: boolean) => {
    setMagicLink(useMagicLink)
    setError(null)
    setSuccessMessage(null)
    setPassword('')
    setConfirmPassword('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    setLoading(true)
    setError(null)
    setSuccessMessage(null)

    try {
      if (magicLink) {
        if (!supabase) {
          setError("That didn't work. Try again.")
          return
        }
        const siteUrl = getSiteUrl()
        const callbackUrl = redirectParam
          ? `${siteUrl}/auth/callback?next=${encodeURIComponent(redirectParam)}`
          : `${siteUrl}/auth/callback`
        const { error: linkError } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            emailRedirectTo: callbackUrl,
            shouldCreateUser: true,
          },
        })
        if (linkError) {
          console.error('Magic link error:', linkError)
          setError(linkError.message || "That didn't work. Try again.")
          return
        }
        setSuccessMessage('Check your email for a link to finish creating your account.')
        return
      }

      if (password !== confirmPassword) {
        setError('Passwords do not match.')
        setLoading(false)
        return
      }

      if (password.length < 6) {
        setError('Password must be at least 6 characters long.')
        setLoading(false)
        return
      }

      if (siteKey && !turnstileToken) {
        setError('Please complete the verification challenge below.')
        setLoading(false)
        return
      }

      // Convert anonymous session into a permanent account (keeps saved places)
      if (supabase) {
        const { data: { user: currentUser } } = await supabase.auth.getUser()
        if (currentUser && (currentUser as { is_anonymous?: boolean }).is_anonymous) {
          const notifyGettingStarted = () =>
            fetch('/api/auth/getting-started', { method: 'POST' }).catch(() => undefined)
          await notifyGettingStarted()
          const { error: upgradeError } = await supabase.auth.updateUser(
            {
              email: email.trim(),
              password,
            },
            { emailRedirectTo: `${getSiteUrl()}/auth/callback` }
          )
          if (upgradeError) {
            setError(upgradeError.message || "That didn't work. Try again.")
            resetTurnstile()
            setLoading(false)
            return
          }
          try {
            await fetch('/api/email-preferences', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ marketing_opt_in: marketingOptIn }),
            })
          } catch {
            // non-blocking
          }
          try {
            await fetch('/api/auth/attribute-guide', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                fromGuide:
                  searchParams.get('from_guide') ||
                  getGuideAttributionFromCookie() ||
                  undefined,
              }),
            })
          } catch {
            // non-blocking
          }
          await notifyGettingStarted()
          trackEvent(AnalyticsEvents.registration, { method: 'upgrade_anonymous' })
          setSuccessMessage('Account ready. Check your email if we ask you to confirm.')
          setLoading(false)
          setTimeout(() => {
            router.push(redirectParam || '/app')
            router.refresh()
          }, 800)
          return
        }
      }

      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          captchaToken: turnstileToken || undefined,
          marketingOptIn,
          fromGuide:
            searchParams.get('from_guide') ||
            getGuideAttributionFromCookie() ||
            undefined,
        }),
      })

      const data = await res.json().catch(() => ({}))
      const message = typeof data.error === 'string' ? data.error : data.message

      if (!res.ok) {
        if (res.status === 429) {
          setError(message || 'Too many signup attempts. Please try again in an hour.')
        } else         if (res.status === 409) {
          setError(message || 'An account with this email already exists. Please sign in instead.')
          const loginHref = redirectParam
            ? `/login?redirect=${encodeURIComponent(redirectParam)}`
            : '/login'
          setTimeout(() => router.push(loginHref), 2000)
        } else {
          setError(message || 'Failed to sign up. Please try again.')
        }
        resetTurnstile()
        setLoading(false)
        return
      }

      // Soft email confirmation: sign in straight away so "Save trip" and other
      // ?redirect= flows keep working. If Supabase blocks unconfirmed sign-in,
      // fall back to the old success message.
      if (supabase) {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        })
        if (!signInError) {
          trackEvent(AnalyticsEvents.registration, { method: 'email' })
          router.replace(redirectParam || '/app')
          router.refresh()
          return
        }
        console.warn('Signup: automatic sign-in failed:', signInError.message)
      }

      setSuccessMessage(message || 'Account created! Please check your email to confirm your account, then you can sign in.')
      setEmail('')
      setPassword('')
      setConfirmPassword('')
      resetTurnstile()
      setLoading(false)
    } catch (err: any) {
      console.error('Signup error:', err)
      setError(err.message || err.error?.message || 'An error occurred. Please try again.')
      resetTurnstile()
      if (process.env.NODE_ENV === 'development') {
        console.error('Full error details:', err)
      }
    } finally {
      setLoading(false)
    }
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50" aria-live="polite" aria-busy="true">
        <div className="text-gray-600" role="status" aria-label="Loading">Loading...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <img
            src="/FIBI Logo.png"
            alt="FIBI"
            className="h-12 w-auto mx-auto mb-4"
          />
          <p className="text-gray-600">Less scrolling. More living.</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm p-8 space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-semibold text-gray-900 mb-2">
              {magicLink ? 'Email me a link' : 'Create your account'}
            </h2>
            {magicLink ? (
              <p className="text-sm text-gray-600">We&apos;ll send a one-time link to your inbox. No password needed.</p>
            ) : (
              <p className="text-sm text-gray-600">Already have an account? <Link href={redirectParam ? `/login?redirect=${encodeURIComponent(redirectParam)}` : '/login'} className="text-gray-900 font-medium hover:underline">Sign in</Link></p>
            )}
          </div>

          {!magicLink && (
            <>
              <SocialAuthButtons
                disabled={loading}
                redirectPath={redirectParam}
                onError={(message) => {
                  setSuccessMessage(null)
                  setError(message || null)
                }}
              />

              <div className="relative">
                <div className="absolute inset-0 flex items-center" aria-hidden="true">
                  <div className="w-full border-t border-gray-200" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="bg-white px-3 text-gray-500">or</span>
                </div>
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" aria-busy={loading} aria-describedby={error ? 'signup-error' : successMessage ? 'signup-success' : undefined}>
            {successMessage && (
              <div id="signup-success" className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm" role="status" aria-live="polite">
                {successMessage}
              </div>
            )}
            {error && (
              <div id="signup-error" className="space-y-2">
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm" role="alert" aria-live="assertive">
                  {error}
                </div>
                {(error.includes('already') && (error.includes('exist') || error.includes('registered'))) && (
                  <p className="text-sm text-gray-600">
                    Forgot your password? <Link href={redirectParam ? `/login?redirect=${encodeURIComponent(redirectParam)}` : '/login'} className="text-gray-900 font-medium hover:underline">Sign in</Link> and use &quot;Forgot password?&quot; to reset it.
                  </p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setError(null)
                }}
                required
                className="w-full px-4 py-2 border border-gray-400 rounded-lg focus:ring-2 focus:ring-sky-400 focus:border-sky-400 text-gray-900 bg-white"
                placeholder="you@example.com"
                autoComplete="email"
              />
            </div>

            {!magicLink && (
            <>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full px-4 py-2 pr-11 border border-gray-400 rounded-lg focus:ring-2 focus:ring-sky-400 focus:border-sky-400 text-gray-900 bg-white"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-gray-500 hover:text-gray-700 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-sky-400 focus:ring-offset-1"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
              <p className="text-xs text-gray-500 mt-1">Must be at least 6 characters</p>
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-1">
                Confirm Password
              </label>
              <div className="relative">
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full px-4 py-2 pr-11 border border-gray-400 rounded-lg focus:ring-2 focus:ring-sky-400 focus:border-sky-400 text-gray-900 bg-white"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((p) => !p)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-gray-500 hover:text-gray-700 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-sky-400 focus:ring-offset-1"
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showConfirmPassword ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <div className="text-sm">
              <button
                type="button"
                onClick={() => switchMode(true)}
                className="text-gray-600 hover:text-gray-900 underline"
              >
                Email me a link
              </button>
            </div>

            <div className="flex items-start gap-3">
              <input
                id="marketingOptIn"
                type="checkbox"
                checked={marketingOptIn}
                onChange={(e) => setMarketingOptIn(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-gray-300 text-gray-900 focus:ring-sky-400"
                aria-describedby="marketingOptIn-description"
              />
              <label id="marketingOptIn-description" htmlFor="marketingOptIn" className="text-sm text-gray-600">
                Send me product updates and tips (optional). You can unsubscribe anytime.
              </label>
            </div>
            </>
            )}

            {siteKey && (
              <div className={magicLink ? 'hidden' : 'flex justify-center'}>
                {turnstileReady ? (
                  <div ref={turnstileContainerRef} />
                ) : (
                  <p className="text-sm text-gray-500">Loading verification...</p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-accent text-white py-3 px-4 rounded-full font-medium hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-sky-400 focus:ring-offset-2"
            >
              {magicLink
                ? loading ? 'Sending link...' : 'Send sign-up link'
                : loading ? 'Creating account...' : 'Sign up'}
            </button>

            {magicLink && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => switchMode(false)}
                  className="text-sm text-gray-600 hover:text-gray-900 underline"
                >
                  Use a password instead
                </button>
              </div>
            )}

            <p className="text-xs text-gray-500 text-center">
              By signing up, you agree to our{' '}
              <Link href="/terms" className="underline hover:no-underline text-gray-700">
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link href="/privacy" className="underline hover:no-underline text-gray-700">
                Privacy Policy
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  )
}

