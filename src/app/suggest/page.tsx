import Link from 'next/link'
import SuggestExperienceForm from '@/components/SuggestExperienceForm'

export default function SuggestPage() {
  return (
    <div className="max-w-3xl mx-auto px-5 sm:px-8 pt-8 sm:pt-12 pb-16">
      <Link href="/discover" className="text-sm text-sky-300 hover:text-sky-200">
        ← Back to Discover
      </Link>
      <h1 className="mt-4 text-3xl sm:text-4xl font-semibold tracking-tight">
        Suggest a place or event
      </h1>
      <p className="mt-2 text-base text-mist-muted max-w-2xl">
        Know somewhere worth the journey? Share the basics and our team will verify the details for Discover.
      </p>
      <div className="mt-8">
        <SuggestExperienceForm />
      </div>
    </div>
  )
}
