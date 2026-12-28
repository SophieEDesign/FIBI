import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

vi.mock('@/lib/admin', () => ({ requireAdmin: vi.fn(), getAdminSupabase: vi.fn() }))
vi.mock('@/lib/experiences/repository', () => ({
  listApprovedDirectoryBoards: vi.fn(),
  listPublishedCatalogueItems: vi.fn(async () => []),
}))
vi.mock('@/lib/site-settings', () => ({ getEmailFooterAddress: vi.fn(async () => 'Somewhere') }))

import { getAdminSupabase, requireAdmin } from '@/lib/admin'
import { listApprovedDirectoryBoards } from '@/lib/experiences/repository'
import { GET } from '@/app/api/admin/emails/board-digest/route'
import { POST } from '@/app/api/admin/emails/campaigns/route'

const board = (id: string, featured: boolean) => ({
  id, name: id, public_description: null, cover_image_url: null, published_at: '',
  public_slug: id, author_name: 'A', place_count: 3, directory_featured: featured, primary_city: null,
})

const insert = vi.fn((row: Record<string, unknown>) => ({
  select: () => ({ single: async () => ({ data: { id: 'c1', ...row }, error: null }) }),
}))

function create(body: Record<string, unknown>) {
  return POST(
    new NextRequest('http://localhost/api/admin/emails/campaigns', {
      method: 'POST',
      body: JSON.stringify({ name: 'Board digest', template_slug: 't', start_from: 'board_digest', ...body }),
    })
  )
}

describe('board digest selection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(requireAdmin).mockResolvedValue({ user: { id: 'a' } as never, userId: 'a' })
    vi.mocked(listApprovedDirectoryBoards).mockResolvedValue([board('star', true), board('chosen', false)])
    vi.mocked(getAdminSupabase).mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: { slug: 't', subject: 's' } }) }),
        }),
        insert,
      }),
    } as unknown as ReturnType<typeof getAdminSupabase>)
  })

  it('only lists boards for admins', async () => {
    vi.mocked(requireAdmin).mockResolvedValue(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }))
    const res = await GET(new NextRequest('http://localhost/api/admin/emails/board-digest'))
    expect(res.status).toBe(401)
    expect(listApprovedDirectoryBoards).not.toHaveBeenCalled()
  })

  it('lists the boards that can be chosen', async () => {
    const res = await GET(new NextRequest('http://localhost/api/admin/emails/board-digest'))
    const { boards } = await res.json()
    expect(boards.map((b: { id: string }) => b.id)).toEqual(['star', 'chosen'])
  })

  it('creates the digest with the chosen board', async () => {
    const res = await create({ board_id: 'chosen' })
    expect(res.status).toBe(201)
    const { campaign } = await res.json()
    expect(campaign.subject).toBe('chosen and a few more places')
    expect(campaign.html_content).toContain('/board/chosen')
  })

  it('refuses a board that is not available', async () => {
    const res = await create({ board_id: 'missing' })
    expect(res.status).toBe(400)
    expect(insert).not.toHaveBeenCalled()
  })
})
