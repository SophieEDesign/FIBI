'use client'

import { useEffect, useState } from 'react'
import UpdatePrompt from './UpdatePrompt'

const CHECK_EVERY_MS = 5 * 60 * 1000

export function isOutdatedBuild(running: string, served: unknown): boolean {
  return Boolean(running) && typeof served === 'string' && served !== '' && served !== running
}

/**
 * Tells an open tab when a newer version of FIBI has gone live.
 */
export default function AppUpdateCheck() {
  const [updateAvailable, setUpdateAvailable] = useState(false)

  useEffect(() => {
    const running = process.env.NEXT_PUBLIC_APP_BUILD || ''
    if (!running) return

    let cancelled = false
    let checking = false

    const check = async (reloadIfOutdated = false) => {
      if (checking) return
      checking = true
      try {
        const response = await fetch('/api/version', { cache: 'no-store' })
        if (!response.ok) return
        const data = await response.json()
        if (cancelled || !isOutdatedBuild(running, data.build)) return
        if (reloadIfOutdated) window.location.reload()
        else setUpdateAvailable(true)
      } catch {
        // Offline or between deploys. Try again later.
      } finally {
        checking = false
      }
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') void check()
    }
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void check(true)
    }

    void check()
    const interval = setInterval(onVisible, CHECK_EVERY_MS)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onPageShow)

    return () => {
      cancelled = true
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [])

  if (!updateAvailable) return null

  return (
    <UpdatePrompt
      onUpdate={() => window.location.reload()}
      onDismiss={() => setUpdateAvailable(false)}
    />
  )
}
