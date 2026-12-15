import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requireUser } from '@/lib/auth'
import { rateLimit } from '@/lib/rate-limit'
import {
  defaultLabelForCategory,
  rowToTripExpense,
  type TripExpenseCategory,
  type TripExpenseKind,
} from '@/lib/costing/trip-expenses'

export const dynamic = 'force-dynamic'

const CATEGORIES = new Set<TripExpenseCategory>([
  'flight',
  'train',
  'coach',
  'ferry',
  'car',
  'parking',
  'food',
  'insurance',
  'other',
])

function schemaMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  const message = error.message ?? ''
  return error.code === '42P01' || error.code === 'PGRST205' || /trip_expense_lines|schema cache/i.test(message)
}

async function assertOwnsItinerary(
  supabase: SupabaseClient,
  userId: string,
  itineraryId: string
): Promise<boolean> {
  const owned = await supabase
    .from('itineraries')
    .select('id')
    .eq('id', itineraryId)
    .eq('user_id', userId)
    .maybeSingle()
  return Boolean(owned.data) && !owned.error
}

function parseAmount(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) return null
  return raw
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth

  const { id: itineraryId } = await context.params
  if (!(await assertOwnsItinerary(auth.supabase, auth.userId, itineraryId))) {
    return NextResponse.json({ error: 'That plan could not be found.' }, { status: 404 })
  }

  const { data, error } = await auth.supabase
    .from('trip_expense_lines')
    .select(
      'id, itinerary_id, kind, category, label, amount_low_pence, amount_high_pence, from_saved_item_id, to_saved_item_id, note, created_at'
    )
    .eq('itinerary_id', itineraryId)
    .eq('user_id', auth.userId)
    .order('created_at', { ascending: true })

  if (schemaMissing(error)) {
    return NextResponse.json({ expenses: [], warning: 'Trip costs need a database update on this project.' })
  }
  if (error) {
    console.error('trip expenses list failed', error.code)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }

  return NextResponse.json({ expenses: (data ?? []).map(rowToTripExpense) })
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth

  const limited = rateLimit(`trip-expense:${auth.userId}`, {
    limit: 60,
    windowMs: 60 * 60 * 1000,
  })
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many updates. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
    )
  }

  const { id: itineraryId } = await context.params
  if (!(await assertOwnsItinerary(auth.supabase, auth.userId, itineraryId))) {
    return NextResponse.json({ error: 'That plan could not be found.' }, { status: 404 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'That cost could not be read.' }, { status: 400 })
  }

  const raw = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const kind: TripExpenseKind = raw.kind === 'travel_leg' ? 'travel_leg' : 'manual'
  const category =
    typeof raw.category === 'string' && CATEGORIES.has(raw.category as TripExpenseCategory)
      ? (raw.category as TripExpenseCategory)
      : 'other'
  const labelRaw = typeof raw.label === 'string' ? raw.label.trim() : ''
  const label = labelRaw || defaultLabelForCategory(category)
  if (label.length > 120) {
    return NextResponse.json({ error: 'Keep the label a little shorter.' }, { status: 400 })
  }

  const low = parseAmount(raw.amountLowPence)
  const high = parseAmount(raw.amountHighPence ?? raw.amountLowPence)
  if (low == null || high == null || high < low) {
    return NextResponse.json({ error: 'Enter a cost in whole pence.' }, { status: 400 })
  }

  const fromSavedItemId = typeof raw.fromSavedItemId === 'string' ? raw.fromSavedItemId : null
  const toSavedItemId = typeof raw.toSavedItemId === 'string' ? raw.toSavedItemId : null
  if (kind === 'travel_leg' && (!fromSavedItemId || !toSavedItemId)) {
    return NextResponse.json({ error: 'Choose the two places for this journey.' }, { status: 400 })
  }

  const note = typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim().slice(0, 280) : null

  // Replace an existing travel leg between the same two places.
  if (kind === 'travel_leg' && fromSavedItemId && toSavedItemId) {
    await auth.supabase
      .from('trip_expense_lines')
      .delete()
      .eq('itinerary_id', itineraryId)
      .eq('user_id', auth.userId)
      .eq('kind', 'travel_leg')
      .eq('from_saved_item_id', fromSavedItemId)
      .eq('to_saved_item_id', toSavedItemId)
  }

  const inserted = await auth.supabase
    .from('trip_expense_lines')
    .insert({
      user_id: auth.userId,
      itinerary_id: itineraryId,
      kind,
      category,
      label,
      amount_low_pence: low,
      amount_high_pence: high,
      from_saved_item_id: fromSavedItemId,
      to_saved_item_id: toSavedItemId,
      note,
    })
    .select(
      'id, itinerary_id, kind, category, label, amount_low_pence, amount_high_pence, from_saved_item_id, to_saved_item_id, note'
    )
    .single()

  if (schemaMissing(inserted.error)) {
    return NextResponse.json(
      { error: 'Saving trip costs needs a database update on this project.' },
      { status: 503 }
    )
  }
  if (inserted.error || !inserted.data) {
    console.error('trip expense save failed', inserted.error?.code)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }

  return NextResponse.json({ expense: rowToTripExpense(inserted.data) })
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request)
  if (auth instanceof NextResponse) return auth

  const { id: itineraryId } = await context.params
  if (!(await assertOwnsItinerary(auth.supabase, auth.userId, itineraryId))) {
    return NextResponse.json({ error: 'That plan could not be found.' }, { status: 404 })
  }

  const expenseId = request.nextUrl.searchParams.get('expenseId')
  if (!expenseId) {
    return NextResponse.json({ error: 'Choose a cost to remove.' }, { status: 400 })
  }

  const deleted = await auth.supabase
    .from('trip_expense_lines')
    .delete()
    .eq('id', expenseId)
    .eq('itinerary_id', itineraryId)
    .eq('user_id', auth.userId)
    .select('id')
    .maybeSingle()

  if (schemaMissing(deleted.error)) {
    return NextResponse.json(
      { error: 'Saving trip costs needs a database update on this project.' },
      { status: 503 }
    )
  }
  if (deleted.error) {
    console.error('trip expense delete failed', deleted.error.code)
    return NextResponse.json({ error: "That didn't work. Try again." }, { status: 500 })
  }
  if (!deleted.data) {
    return NextResponse.json({ error: 'That cost could not be found.' }, { status: 404 })
  }

  return NextResponse.json({ ok: true })
}
