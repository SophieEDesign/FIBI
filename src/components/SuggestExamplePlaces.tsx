import Link from 'next/link'
import { coverForExperience } from '@/lib/discover/editorial-images'
import type { CatalogueItem } from '@/lib/discover/types'
import { createPublicDirectoryClient, listPublishedCatalogueItems } from '@/lib/experiences/repository'

function usableCover(item: CatalogueItem): { src: string; alt: string } | null {
  const cover = coverForExperience(item)
  if (!cover.src) return null
  if (cover.src.includes('hero-image.png')) return null
  if (/maps\.google|maps\.googleapis|tile\.openstreetmap/i.test(cover.src)) return null
  return { src: cover.src, alt: cover.alt }
}

async function communitySlugs(): Promise<Set<string>> {
  const supabase = createPublicDirectoryClient()
  if (!supabase) return new Set()
  try {
    const { data } = await supabase
      .from('experiences')
      .select('slug')
      .eq('status', 'published')
      .eq('origin_source', 'community')
      .limit(24)
    return new Set((data ?? []).map((row) => String(row.slug)))
  } catch {
    return new Set()
  }
}

export default async function SuggestExamplePlaces() {
  let items: CatalogueItem[] = []
  let community = new Set<string>()
  try {
    const [published, communitySet] = await Promise.all([
      listPublishedCatalogueItems(),
      communitySlugs(),
    ])
    items = published
    community = communitySet
  } catch {
    return null
  }
  const withPhotos = items.filter((item) => usableCover(item))
  const fromCommunity = withPhotos.filter((item) => community.has(item.slug || item.id))
  const pool = fromCommunity.length >= 3 ? fromCommunity : withPhotos
  const picks = pool.slice(0, 3)
  if (picks.length === 0) return null

  const heading =
    fromCommunity.length >= 3 ? 'Recently added from suggestions' : 'Some places people love on FIBI'

  return (
    <section className="mt-12 space-y-4">
      <h2 className="text-lg font-semibold">{heading}</h2>
      <ul className="grid gap-3 sm:grid-cols-3">
        {picks.map((item) => {
          const cover = usableCover(item)
          if (!cover) return null
          const href = `/discover/${item.slug || item.id}`
          return (
            <li key={item.id}>
              <Link
                href={href}
                className="block overflow-hidden rounded-2xl border border-night-700 bg-night-800 hover:border-sky-400/40 transition-colors"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cover.src} alt={cover.alt} className="h-28 w-full object-cover" />
                <div className="px-3 py-3">
                  <p className="text-sm font-medium text-mist truncate">{item.title}</p>
                  <p className="text-xs text-mist-faint truncate">{item.where}</p>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
