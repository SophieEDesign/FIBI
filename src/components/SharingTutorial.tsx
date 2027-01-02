'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import HowToShareGuide from '@/components/HowToShareGuide'
import { usePWAInstall } from '@/hooks/usePWAInstall'
import { FIBI_WELCOME_DISMISSED_EVENT } from '@/components/InstallNudge'
import { useIsIos } from '@/lib/useIsIos'
import { createClient } from '@/lib/supabase/client'
import { rememberWelcomeDismissed, shouldAutoOpenWelcome } from '@/lib/welcome-howto'

const WELCOME_KEY = 'fibi-welcome-howto-shown'
/** Legacy key from the old post-install-only tutorial */
const LEGACY_KEY = 'fibi-sharing-tutorial-shown'

function markShown() {
  try {
    localStorage.setItem(WELCOME_KEY, 'true')
    localStorage.setItem(LEGACY_KEY, 'true')
    window.dispatchEvent(new Event(FIBI_WELCOME_DISMISSED_EVENT))
  } catch {
    // ignore
  }
}

/**
 * First-visit how-to — shown once.
 * Includes “add to home screen” only when the app is not already installed.
 */
export default function SharingTutorial({
  userId,
  onClose,
}: {
  userId?: string
  /** When set, the modal is opened on request and this is called when it closes. */
  onClose?: () => void
}) {
  const manual = Boolean(onClose)
  const [showTutorial, setShowTutorial] = useState(manual)
  const [showInstallHelp, setShowInstallHelp] = useState(false)
  const { ready, isInstalled, isInstallable, promptInstall } = usePWAInstall()
  const isIos = useIsIos()

  useEffect(() => {
    if (manual || !ready || !userId || typeof window === 'undefined') return

    try {
      if (localStorage.getItem(WELCOME_KEY) === 'true' || localStorage.getItem(LEGACY_KEY) === 'true') return
    } catch {
      // Storage unavailable: fall back to the account check.
    }

    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    void shouldAutoOpenWelcome(createClient(), userId).then((open) => {
      if (cancelled) return
      if (!open) {
        markShown()
        return
      }
      timer = setTimeout(() => setShowTutorial(true), 600)
    })
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [ready, userId, manual])

  const handleDismiss = () => {
    setShowTutorial(false)
    if (onClose) {
      onClose()
      return
    }
    markShown()
    if (userId) void rememberWelcomeDismissed(createClient(), userId)
  }

  const handleInstall = async () => {
    if (isInstallable) {
      try {
        const accepted = await promptInstall()
        if (accepted) {
          handleDismiss()
          return
        }
      } catch {
        // fall through
      }
    }
    setShowInstallHelp(true)
  }

  if (!showTutorial) {
    return null
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-labelledby="welcome-howto-title">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between mb-4">
          <h2 id="welcome-howto-title" className="text-2xl font-medium text-charcoal">How FIBI works</h2>
          <button
            onClick={handleDismiss}
            className="text-secondary hover:text-charcoal transition-colors"
            aria-label="Close"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-6">
          <p className="text-secondary">
            Save places from TikTok or Instagram, then organise them into plans when you&apos;re ready.
          </p>

          <HowToShareGuide variant="gif" />

          <div className="space-y-4">
            <h3 className="text-lg font-medium text-charcoal">Save a place</h3>
            <div className="space-y-3">
              <div className="flex gap-3">
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center text-sm font-semibold">
                  1
                </div>
                <div>
                  <p className="text-charcoal font-medium">Find something you like</p>
                  <p className="text-sm text-secondary">A café, beach, or day out on TikTok or Instagram</p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center text-sm font-semibold">
                  2
                </div>
                <div>
                  <p className="text-charcoal font-medium">{isIos ? 'Copy the link' : 'Tap Share'}</p>
                  <p className="text-sm text-secondary">
                    {isIos
                      ? 'Use Share, then Copy link'
                      : isInstalled
                        ? 'Use the share icon, then choose FIBI'
                        : 'Use the share icon — or copy the link and paste it in FIBI'}
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center text-sm font-semibold">
                  3
                </div>
                <div>
                  <p className="text-charcoal font-medium">
                    {isIos || !isInstalled ? 'Open FIBI and paste' : 'Select FIBI'}
                  </p>
                  <p className="text-sm text-secondary">
                    {isIos || !isInstalled
                      ? 'Tap Save an experience and paste the link'
                      : 'It appears in your share sheet with your other apps'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {!isInstalled && (
            <div className="rounded-2xl border border-sky-100 bg-sky-50 p-4 space-y-3">
              <div>
                <p className="text-sm font-medium text-charcoal">Keep FIBI on your phone</p>
                <p className="mt-0.5 text-sm text-secondary">
                  Add it to your home screen so it opens like an app.
                </p>
              </div>
              <button
                type="button"
                onClick={handleInstall}
                className="w-full h-11 rounded-full bg-sky-500 text-white text-sm font-medium hover:bg-sky-600"
              >
                Add to home screen
              </button>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <button
              onClick={handleDismiss}
              className="w-full h-11 rounded-full bg-charcoal text-white text-sm font-medium hover:opacity-90"
            >
              Got it
            </button>
            {!manual && (
              <Link
                href="/app/how-to"
                onClick={handleDismiss}
                className="text-center text-sm font-medium text-sky-700 underline underline-offset-2 py-1"
              >
                More detail
              </Link>
            )}
          </div>
        </div>
      </div>

      {showInstallHelp && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full">
            <h3 className="text-lg font-medium text-charcoal mb-2">Add FIBI to your home screen</h3>
            <div className="text-sm text-charcoal space-y-3 mb-5">
              {isIos ? (
                <ol className="list-decimal list-inside space-y-1 text-secondary">
                  <li>Tap Share at the bottom</li>
                  <li>Scroll down and tap Add to Home Screen</li>
                  <li>Tap Add</li>
                </ol>
              ) : (
                <ol className="list-decimal list-inside space-y-1 text-secondary">
                  <li>Tap the menu in the top right</li>
                  <li>Choose Add to Home screen, or Install app</li>
                  <li>Confirm</li>
                </ol>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowInstallHelp(false)
                handleDismiss()
              }}
              className="w-full h-11 rounded-full bg-sky-500 text-white text-sm font-medium hover:bg-sky-600"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
