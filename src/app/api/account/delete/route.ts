import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { getAdminSupabase } from '@/lib/admin'
import { isAnonymousUser } from '@/lib/anonymous-auth'
import { rateLimit } from '@/lib/rate-limit'
import { accountError, isSameOrigin } from '@/lib/account-data'
import { confirmsDeletion } from '@/lib/account-confirmation'
import { removeUserFiles } from '@/lib/account-storage'

export const dynamic = 'force-dynamic'

/** POST /api/account/delete — permanently delete the signed-in user's own account. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return accountError("That didn't work. Try again from your profile.", 403)

  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return accountError('Sign in to delete your account.', 401)
  const { user } = auth
  if (isAnonymousUser(user)) return accountError('Sign in to delete your account.', 403)

  const limit = rateLimit(`account-delete:${user.id}`, { limit: 5, windowMs: 15 * 60_000 })
  if (!limit.ok) {
    return accountError('Too many tries. Wait a few minutes, then try again.', 429, {
      'Retry-After': String(limit.retryAfterSec),
    })
  }

  const body = await request.json().catch(() => null)
  if (!confirmsDeletion(body?.confirmation, user.email)) {
    return accountError('Type DELETE or your email address to confirm.', 400)
  }

  try {
    const admin = getAdminSupabase()
    const userId = user.id

    await admin
      .from('experience_submissions')
      .update({ show_credit: false, credit_display_name: null })
      .eq('submitted_by', userId)

    const { error } = await admin.auth.admin.deleteUser(userId)
    if (error) throw error

    try {
      await removeUserFiles(admin.storage.from('screenshots'), userId)
    } catch (storageError) {
      console.error('account/delete storage cleanup', storageError)
    }

    const response = NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'private, no-store' } })
    for (const cookie of request.cookies.getAll()) {
      if (cookie.name.startsWith('sb-') && cookie.name.includes('auth-token')) {
        response.cookies.set(cookie.name, '', { path: '/', maxAge: 0 })
      }
    }
    return response
  } catch (error) {
    console.error('account/delete', error)
    return accountError("We couldn't delete your account. Try again.", 500)
  }
}
