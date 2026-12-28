type DbError = { code?: string | null; message?: string | null } | null | undefined

const MISSING_CODES = new Set(['42703', '42P01', '42883', 'PGRST202', 'PGRST204', 'PGRST205'])

/** True when a query failed because a table, column or function hasn't been migrated yet. */
export function isMissingSchema(error: DbError): boolean {
  if (!error) return false
  if (error.code && MISSING_CODES.has(error.code)) return true
  return /does not exist|could not find|schema cache|missing rpc/i.test(error.message ?? '')
}

export const MIGRATIONS_NEEDED = 'Apply the latest database migrations to use this.'
