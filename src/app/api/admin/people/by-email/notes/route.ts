import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin'
import { handleCrm } from '@/lib/admin-crm'

export const dynamic = 'force-dynamic'

// Admin notes for a contact without an account: ?email=

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  return handleCrm('notes', request, auth.userId)
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  return handleCrm('notes', request, auth.userId)
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  return handleCrm('notes', request, auth.userId)
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  return handleCrm('notes', request, auth.userId)
}
