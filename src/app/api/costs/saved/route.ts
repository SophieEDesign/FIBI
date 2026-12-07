import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth

  const savedItemId = request.nextUrl.searchParams.get('savedItemId')
  if (!savedItemId) {
    return NextResponse.json({ error: 'Choose a saved experience.' }, { status: 400 })
  }

  const { data, error } = await auth.supabase
    .from('cost_scenarios')
    .select('id, complete, total_low_pence, total_high_pence, currency, calculation_version, created_at, result')
    .eq('user_id', auth.userId)
    .eq('saved_item_id', savedItemId)
    .order('created_at', { ascending: false })
    .limit(5)

  if (error) {
    const missing =
      error.code === '42P01' ||
      error.code === 'PGRST205' ||
      /cost_scenarios|schema cache/i.test(error.message ?? '')
    if (missing) return NextResponse.json({ scenarios: [] })
    console.error('cost scenario list failed', error.code)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }

  return NextResponse.json({
    scenarios: (data ?? []).map((row) => ({
      id: row.id,
      complete: row.complete,
      totalLowPence: row.total_low_pence,
      totalHighPence: row.total_high_pence,
      currency: row.currency,
      calculationVersion: row.calculation_version,
      createdAt: row.created_at,
      result: row.result,
    })),
  })
}
