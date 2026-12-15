/**
 * Best-effort client error reporting for soft launch.
 * Posts to /api/client-error when available. No PII; truncated message only.
 * Replace with Sentry (NEXT_PUBLIC_SENTRY_DSN) when you are ready for full monitoring.
 */
export function reportClientError(error: unknown, context?: string): void {
  try {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'Unknown client error'
    const body = JSON.stringify({
      message: message.slice(0, 500),
      context: context?.slice(0, 120) || null,
      path: typeof window !== 'undefined' ? window.location.pathname.slice(0, 200) : null,
    })
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon('/api/client-error', new Blob([body], { type: 'application/json' }))
      return
    }
    void fetch('/api/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    })
  } catch {
    // Never throw from reporting.
  }
}
