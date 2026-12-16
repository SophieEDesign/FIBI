/**
 * Provider-independent event occurrence ingest.
 * No paid adapters — editorial CSV/JSON and future providers share this DTO.
 */

export type EventImportSource =
  | 'editorial'
  | 'catalogue_import'
  | 'manual'
  | 'provider_ticketmaster'
  | 'provider_skiddle'
  | 'provider_other'

export interface EventImportOccurrence {
  /** Stable key within the experience (required for dedup). */
  occurrenceKey: string
  startDate: string
  endDate?: string | null
  startsAt?: string | null
  label?: string | null
  officialUrl?: string | null
  bookingUrl?: string | null
  adultTicketPence?: number | null
  childTicketPence?: number | null
  currency?: string
  /** Required — who said these dates are real. */
  sourceAttribution: string
  /** External id from a future provider, when present. */
  externalId?: string | null
  externalProvider?: string | null
  /** Dates must be verified before ingest marks them scheduled. */
  datesVerified: boolean
}

export interface EventImportBatch {
  experienceId: string
  source: EventImportSource
  occurrences: EventImportOccurrence[]
}

export interface EventIngestResult {
  upserted: number
  skipped: number
  errors: string[]
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

/**
 * Validate a single occurrence before DB write.
 */
export function validateEventImportOccurrence(
  occ: EventImportOccurrence
): string | null {
  if (!occ.occurrenceKey?.trim()) return 'occurrenceKey is required'
  if (!occ.startDate || !isIsoDate(occ.startDate)) return 'startDate must be YYYY-MM-DD'
  if (occ.endDate && !isIsoDate(occ.endDate)) return 'endDate must be YYYY-MM-DD'
  if (!occ.sourceAttribution?.trim()) return 'sourceAttribution is required'
  if (!occ.datesVerified) return 'datesVerified must be true before import'
  return null
}

export type OccurrenceUpsertRow = {
  experience_id: string
  occurrence_key: string
  label: string | null
  start_date: string
  end_date: string | null
  starts_at: string | null
  official_url: string | null
  booking_url: string | null
  status: 'scheduled'
  adult_ticket_pence: number | null
  child_ticket_pence: number | null
  currency: string
  price_verified_at: string | null
}

export function toOccurrenceUpsertRows(
  batch: EventImportBatch,
  nowIso = new Date().toISOString()
): { rows: OccurrenceUpsertRow[]; errors: string[]; skipped: number } {
  const rows: OccurrenceUpsertRow[] = []
  const errors: string[] = []
  let skipped = 0
  const seen = new Set<string>()

  for (const occ of batch.occurrences) {
    const err = validateEventImportOccurrence(occ)
    if (err) {
      errors.push(`${occ.occurrenceKey || 'row'}: ${err}`)
      skipped += 1
      continue
    }
    const key = occ.occurrenceKey.trim()
    if (seen.has(key)) {
      skipped += 1
      continue
    }
    seen.add(key)
    rows.push({
      experience_id: batch.experienceId,
      occurrence_key: key,
      label: occ.label?.trim() || null,
      start_date: occ.startDate,
      end_date: occ.endDate || null,
      starts_at: occ.startsAt || null,
      official_url: occ.officialUrl || null,
      booking_url: occ.bookingUrl || null,
      status: 'scheduled',
      adult_ticket_pence: occ.adultTicketPence ?? null,
      child_ticket_pence: occ.childTicketPence ?? null,
      currency: occ.currency || 'GBP',
      price_verified_at: null,
    })
  }

  void nowIso
  return { rows, errors, skipped }
}

/**
 * Mark occurrences past when end_date (or start_date) is before today.
 */
export function occurrenceShouldExpire(
  row: { end_date?: string | null; start_date: string; status: string },
  todayIsoDate: string
): boolean {
  if (row.status === 'past' || row.status === 'cancelled') return false
  const end = row.end_date || row.start_date
  return end < todayIsoDate
}
