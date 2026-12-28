import { ShareOpenBeacon } from '@/components/AnalyticsBeacon'
import SharedItineraryView from '@/components/SharedItineraryView'
import { pickSharePreviewImage } from '@/lib/share-preview-image'
import { createClient } from '@/lib/supabase/server'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'

function getSiteUrl(): string {
  if (typeof process !== 'undefined') {
    if (process.env.NEXT_PUBLIC_SITE_URL) {
      return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
    }
    if (process.env.VERCEL_URL) {
      return `https://${process.env.VERCEL_URL}`
    }
  }
  return 'https://fibi.world'
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>
}): Promise<Metadata> {
  const { token } = await params
  const siteUrl = getSiteUrl()

  try {
    const supabase = await createClient()
    // Token-scoped RPC only — do not SELECT itinerary_shares (P0 lock-down)
    const { data: metaRows } = await supabase.rpc('get_shared_itinerary_meta', {
      share_token_param: token,
    })
    const itinerary = metaRows?.[0]

    if (itinerary) {
      let items: Array<{ thumbnail_url?: string | null; screenshot_url?: string | null }> = []
      if (!itinerary.cover_image_url) {
        const { data: itemRows } = await supabase.rpc('get_shared_itinerary_items', {
          share_token_param: token,
        })
        items = itemRows ?? []
      }

      const image = pickSharePreviewImage({
        coverImageUrl: itinerary.cover_image_url,
        items,
        siteUrl,
      })

      return {
        title: `${itinerary.name} - Shared trip`,
        robots: { index: false, follow: false },
        description: `View this shared travel trip: ${itinerary.name}`,
        openGraph: {
          title: `${itinerary.name} - Shared trip`,
          description: `View this shared travel trip: ${itinerary.name}`,
          type: 'website',
          url: `${siteUrl}/share/itinerary/${token}`,
          images: [
            {
              url: image,
              width: 1200,
              height: 630,
              alt: `${itinerary.name} - Shared trip`,
            },
          ],
        },
        twitter: {
          card: 'summary_large_image',
          title: `${itinerary.name} - Shared trip`,
          description: `View this shared travel trip: ${itinerary.name}`,
          images: [image],
        },
      }
    }
  } catch (error) {
    console.error('Error generating metadata for shared itinerary:', error)
  }

  // Fallback metadata
  return {
    title: 'Shared trip',
    robots: { index: false, follow: false },
    description: 'View this shared travel trip',
    openGraph: {
      title: 'Shared trip | FIBI',
      description: 'View this shared travel trip',
      type: 'website',
      url: `${siteUrl}/share/itinerary/${token}`,
      images: [
        {
          url: `${siteUrl}/hero-image.png`,
          width: 1200,
          height: 630,
          alt: 'Shared trip | FIBI',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: 'Shared trip | FIBI',
      description: 'View this shared travel trip',
      images: [`${siteUrl}/hero-image.png`],
    },
  }
}

export default async function SharedItineraryPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  return (
    <>
      <ShareOpenBeacon shareType="itinerary_token" />
      <SharedItineraryView shareToken={token} />
    </>
  )
}
