import type { SupabaseClient } from '@supabase/supabase-js'
import { coverForBoard } from '@/components/CollectionBoardCard'
import type { CatalogueItem } from '@/lib/discover/types'
import { emailLinkStyle } from '@/lib/email-layout'
import { createModule, modulesToHtml, type EmailModule } from '@/lib/email-modules'
import { listApprovedDirectoryBoards, listPublishedCatalogueItems } from '@/lib/experiences/repository'
import { getSiteBaseUrl } from '@/lib/unsubscribe-token'
import type { ApprovedDirectoryBoard } from '@/types/database'

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function absoluteUrl(base: string, url: string): string | null {
  if (/^https?:\/\//i.test(url)) return url
  if (url.startsWith('/') && !url.startsWith('//')) return `${base}${url}`
  return null
}

function text(html: string): EmailModule {
  return { ...createModule('text'), html }
}

export function buildBoardDigestModules(
  boards: ApprovedDirectoryBoard[],
  places: CatalogueItem[],
  siteUrl: string,
  boardId?: string | null
): { modules: EmailModule[]; subject: string; previewText: string } {
  const base = siteUrl.replace(/\/+$/, '')
  const board = boardId
    ? boards.find((b) => b.id === boardId)
    : (boards.find((b) => b.directory_featured) ?? boards[0])
  const published = places.filter((p) => p.experienceId).slice(0, 3)

  const modules: EmailModule[] = [
    { ...createModule('heading'), heading: 'A few places to keep' },
    text('<p>Hi {first_name},</p><p>Here are a few ideas for your next trip.</p>'),
  ]

  if (board) {
    const cover = absoluteUrl(base, coverForBoard(board))
    if (cover) modules.push({ ...createModule('image'), src: cover, alt: board.name })
    const count = `${board.place_count} ${board.place_count === 1 ? 'place' : 'places'}`
    modules.push(
      text(
        `<p><strong>${escapeHtml(board.name)}</strong><br />${count}</p>` +
          (board.public_description ? `<p>${escapeHtml(board.public_description)}</p>` : '')
      )
    )
    modules.push({
      ...createModule('button'),
      label: 'See this board',
      url: `${base}/board/${encodeURIComponent(board.public_slug)}`,
    })
  }

  if (published.length > 0) {
    modules.push(createModule('divider'))
    modules.push(text('<p><strong>More from Discover</strong></p>'))
    for (const place of published) {
      const url = `${base}/discover/${encodeURIComponent(place.slug || place.id)}`
      const where = place.where ? ` · ${escapeHtml(place.where)}` : ''
      modules.push(
        text(
          `<p><a href="${url}" style="${emailLinkStyle()}">${escapeHtml(place.title)}</a>${where}` +
            (place.summary ? `<br />${escapeHtml(place.summary)}` : '') +
            '</p>'
        )
      )
    }
  }

  return {
    modules,
    subject: board ? `${board.name} and a few more places` : 'A few places to keep',
    previewText: 'A ready-made board and a few places worth keeping.',
  }
}

/** Returns null when the chosen board is no longer available. */
export async function buildBoardDigest(admin: SupabaseClient, boardId?: string | null) {
  const [boards, places] = await Promise.all([
    listApprovedDirectoryBoards(admin),
    listPublishedCatalogueItems(admin),
  ])
  if (boardId && !boards.some((b) => b.id === boardId)) return null
  const digest = buildBoardDigestModules(boards, places, getSiteBaseUrl(), boardId)
  return { ...digest, html: modulesToHtml(digest.modules) }
}
