'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePWAInstall } from '@/hooks/usePWAInstall'

const DISMISS_KEY = 'fibi-install-nudge-dismissed'
const WELCOME_KEY = 'fibi-welcome-howto-shown'
const LEGACY_WELCOME_KEY = 'fibi-sharing-tutorial-shown'
export const FIBI_WELCOME_DISMISSED_EVENT = 'fibi-welcome-dismissed'

function welcomeAlreadyShown(): boolean {
  return (
    localStorage.getItem(WELCOME_KEY) === 'true' ||
    localStorage.getItem(LEGACY_WELCOME_KEY) === 'true'
  )
}

/**
 * Soft “add to home screen” banner.
 * Only shows when the app is not already installed, on mobile, after the
 * first-visit how-to has been seen (or dismissed), and until the user dismisses it.
 */
export default function InstallNudge() {
  const { ready, isInstalled, isMobile, isInstallable, promptInstall } = usePWAInstall()
  const [visible, setVisible] = useState(false)
  const [showHelp, setShowHelp] = useState(false)

  useEffect(() => {
    if (!ready || typeof window === 'undefined') return

    const evaluate = () => {
      if (isInstalled || !isMobile) {
        setVisible(false)
        return
      }
      if (localStorage.getItem(DISMISS_KEY) === 'true') {
        setVisible(false)
        return
      }
      // Let the welcome how-to go first if it hasn’t been shown yet
      if (!welcomeAlreadyShown()) {
        setVisible(false)
        return
      }
      setVisible(true)
    }

    evaluate()
    window.addEventListener(FIBI_WELCOME_DISMISSED_EVENT, evaluate)
    return () => window.removeEventListener(FIBI_WELCOME_DISMISSED_EVENT, evaluate)
  }, [ready, isInstalled, isMobile])

  const dismiss = () => {
    setVisible(false)
    try {
      localStorage.setItem(DISMISS_KEY, 'true')
    } catch {
      // ignore
    }
  }

  const handleInstall = async () => {
    if (isInstallable) {
      try {
        const accepted = await promptInstall()
        if (accepted) {
          dismiss()
          return
        }
      } catch {
        // fall through to help
      }
    }
    setShowHelp(true)
  }

  if (!visible) return null

  return (
    <>
      <div className="mb-7 flex items-center gap-4 rounded-2xl border border-sky-100 bg-sky-50 px-4 py-4 md:px-5">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-charcoal">Keep Fibi on your phone</p>
          <p className="mt-0.5 text-sm text-secondary">
            Add it to your home screen — it opens like an app and stays signed in.{' '}
            <button
              type="button"
              onClick={handleInstall}
              className="font-medium text-sky-700 underline underline-offset-2"
            >
              Add to home screen
            </button>
            {' · '}
            <Link href="/app/how-to" className="font-medium text-sky-700 underline underline-offset-2">
              How to use
            </Link>
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="p-1.5 -m-1 rounded-lg text-secondary hover:text-charcoal hover:bg-white/60"
          aria-label="Dismiss"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {showHelp && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full">
            <h3 className="text-lg font-medium text-charcoal mb-2">Add Fibi to your home screen</h3>
            <p className="text-sm text-secondary mb-4">Then it opens like an app.</p>
            <div className="text-sm text-charcoal space-y-3 mb-5">
              <div>
                <p className="font-medium mb-1">iPhone (Safari)</p>
                <ol className="list-decimal list-inside space-y-1 text-secondary">
                  <li>Tap Share at the bottom</li>
                  <li>Scroll down and tap Add to Home Screen</li>
                  <li>Tap Add</li>
                </ol>
              </div>
              <div>
                <p className="font-medium mb-1">Android (Chrome)</p>
                <ol className="list-decimal list-inside space-y-1 text-secondary">
                  <li>Tap the menu in the top right</li>
                  <li>Choose Add to Home screen, or Install app</li>
                  <li>Confirm</li>
                </ol>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowHelp(false)
                dismiss()
              }}
              className="w-full h-11 rounded-full bg-sky-500 text-white text-sm font-medium hover:bg-sky-600"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  )
}
