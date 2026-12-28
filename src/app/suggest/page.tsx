import Link from 'next/link'
import SuggestExamplePlaces from '@/components/SuggestExamplePlaces'
import SuggestExperienceForm from '@/components/SuggestExperienceForm'

export default function SuggestPage() {
  return (
    <div className="max-w-3xl mx-auto px-5 sm:px-8 pt-8 sm:pt-12 pb-16">
      <Link href="/discover" className="text-sm text-sky-300 hover:text-sky-200">
        ← Back to Discover
      </Link>
      <h1 className="mt-4 text-3xl sm:text-4xl font-semibold tracking-tight">
        Share a place you love
      </h1>
      <p className="mt-2 text-base text-mist-muted max-w-2xl">
        Found somewhere worth remembering? Send it our way. A link or a name is enough, and our team
        checks every suggestion before it appears on FIBI.
      </p>
      <div className="mt-8">
        <SuggestExperienceForm />
      </div>

      <ol className="mt-10 grid gap-3 sm:grid-cols-3 text-sm text-mist-muted">
        <li className="rounded-2xl border border-night-700 bg-night-800/70 px-4 py-3">
          <span className="block text-xs text-sky-300 mb-1">1</span>
          Share a link or name
        </li>
        <li className="rounded-2xl border border-night-700 bg-night-800/70 px-4 py-3">
          <span className="block text-xs text-sky-300 mb-1">2</span>
          We check the details
        </li>
        <li className="rounded-2xl border border-night-700 bg-night-800/70 px-4 py-3">
          <span className="block text-xs text-sky-300 mb-1">3</span>
          It joins FIBI for everyone
        </li>
      </ol>

      <SuggestExamplePlaces />

      <p className="mt-10 text-sm text-mist-muted">
        Just want to save it for yourself?{' '}
        <Link href="/add" className="text-sky-300 hover:text-sky-200">
          Save a place
        </Link>
        .
      </p>
    </div>
  )
}
