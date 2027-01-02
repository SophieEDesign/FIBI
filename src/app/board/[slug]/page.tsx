import { BoardOpenBeacon } from '@/components/AnalyticsBeacon'
import TripBoardView from '@/components/TripBoardView'
import { boardCover } from '@/lib/board-cover'
import { boardCreditLine } from '@/lib/board-credit'
import { mergeExperienceCoords } from '@/lib/board-place-coords'
import { createClient } from '@/lib/supabase/server'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache, type ComponentProps } from 'react'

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

const loadBoard = cache(async (slug: string) => {
  const supabase = await createClient()
  const { data: boards, error } = await supabase.rpc('get_published_board', {
    slug_param: slug,
  })
  if (error || !boards?.length) return null

  const { data: items } = await supabase.rpc('get_published_board_items', {
    slug_param: slug,
  })

  const boardItems = items ?? []
  const slugs = [
    ...new Set(
      boardItems
        .map((item: { experience_slug?: string | null }) => item.experience_slug)
        .filter((experienceSlug: string | null | undefined): experienceSlug is string =>
          Boolean(experienceSlug)
        )
    ),
  ]

  let locatedItems = boardItems
  if (slugs.length > 0) {
    const { data: experiences } = await supabase
      .from('experiences')
      .select('slug, latitude, longitude, formatted_address, city')
      .eq('status', 'published')
      .in('slug', slugs)
    locatedItems = mergeExperienceCoords(boardItems, experiences ?? [])
  }

  return {
    board: boards[0],
    items: locatedItems,
  }
})

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const siteUrl = getSiteUrl()
  const loaded = await loadBoard(slug)

  if (!loaded) {
    return {
      title: 'Travel board',
      description: 'A shared travel board on FIBI',
      robots: { index: false, follow: false },
    }
  }

  const board = loaded.board
  const items = loaded.items as ComponentProps<typeof TripBoardView>['items']
  const count = Number(board.place_count) || items.length
  const cities = [
    ...new Set(
      items
        .map((i: { location_city?: string | null }) => i.location_city)
        .filter(Boolean)
    ),
  ]
  const placeHint =
    cities.length === 1
      ? `${count} places in ${cities[0]}`
      : `${count} place${count === 1 ? '' : 's'}`

  const description = `${placeHint}, saved on FIBI. ${boardCreditLine(board)}.`
  const cover = boardCover(
    board,
    items
      .filter((i: { screenshot_url?: string | null }) => !i.screenshot_url)
      .map((i: { thumbnail_url?: string | null }) => i.thumbnail_url)
  )
  const image =
    (cover?.startsWith('/') ? `${siteUrl}${cover}` : cover) ||
    items.find((i: { screenshot_url?: string | null; thumbnail_url?: string | null }) =>
      i.screenshot_url || i.thumbnail_url
    )?.screenshot_url ||
    items.find((i: { thumbnail_url?: string | null }) => i.thumbnail_url)?.thumbnail_url ||
    `${siteUrl}/hero-image.png`

  const title = `${board.name} · Travel board`

  return {
    title,
    description,
    alternates: { canonical: `${siteUrl}/board/${slug}` },
    ...(board.directory_status === 'approved' ? {} : { robots: { index: false, follow: false } }),
    openGraph: {
      title: board.name,
      description,
      type: 'website',
      url: `${siteUrl}/board/${slug}`,
      images: [{ url: image, width: 1200, height: 630, alt: board.name }],
    },
    twitter: {
      card: 'summary_large_image',
      title: board.name,
      description,
      images: [image],
    },
  }
}

export default async function TripBoardPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const loaded = await loadBoard(slug)
  if (!loaded) notFound()

  return (
    <>
      <BoardOpenBeacon slug={slug} />
      <TripBoardView
        slug={slug}
        board={loaded.board}
        items={loaded.items as ComponentProps<typeof TripBoardView>['items']}
      />
    </>
  )
}
