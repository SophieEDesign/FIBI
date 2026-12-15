import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="min-h-[70vh] flex flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-sm font-medium text-gray-500">Page not found</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-gray-900">
        That page isn’t here.
      </h1>
      <p className="mt-3 max-w-md text-base text-gray-600">
        It may have moved, or the link might be out of date. Start from home or Discover.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-white hover:opacity-90"
        >
          Go home
        </Link>
        <Link
          href="/discover"
          className="inline-flex items-center justify-center rounded-full border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-800 hover:bg-gray-50"
        >
          Discover
        </Link>
      </div>
    </main>
  )
}
