import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminSupabase } from '@/lib/admin'
import { listApprovedDirectoryBoards } from '@/lib/experiences/repository'

export const dynamic = 'force-dynamic'

/** GET /api/admin/emails/board-digest — boards that can be used in a board digest email. */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth

    const boards = await listApprovedDirectoryBoards(getAdminSupabase())
    return NextResponse.json({ boards })
  } catch (e) {
    console.error('board-digest GET', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
