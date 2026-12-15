'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { reportClientError } from '@/lib/client-error-report'

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('App error:', error)
    reportClientError(error, error.digest ? `digest:${error.digest}` : 'app-error')
  }, [error])

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-gray-50" role="alert" aria-live="assertive">
      <div className="max-w-md w-full text-center">
        <h1 className="text-2xl font-semibold text-gray-900 mb-2">
          That didn’t work
        </h1>
        <p className="text-gray-600 mb-6" id="error-message">
          Something unexpected happened. Try again in a moment.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => reset()}
            className="px-4 py-2 bg-accent text-white rounded-full hover:bg-accent-hover transition-colors"
            aria-label="Try again"
          >
            Try again
          </button>
          <Link
            href="/"
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-100 transition-colors"
            aria-label="Go to home page"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  )
}
