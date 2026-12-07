import type { SupabaseClient } from '@supabase/supabase-js'

/** Admin-only view of who sent a suggestion. Never exposed on public routes. */
export interface SubmitterSummary {
  userId: string
  name: string | null
  email: string | null
  /** Total community suggestions this account has sent, including this one. */
  totalSubmissions: number
}

/**
 * Load submitter details for the admin moderation queue.
 * Uses the service-role client, so callers must have passed requireAdmin().
 */
export async function loadSubmitterSummaries(
  admin: SupabaseClient,
  userIds: string[]
): Promise<Map<string, SubmitterSummary>> {
  const out = new Map<string, SubmitterSummary>()
  const ids = [...new Set(userIds.filter(Boolean))]
  if (ids.length === 0) return out

  const [profilesRes, countsRes, authResults] = await Promise.all([
    admin.from('profiles').select('id, full_name').in('id', ids),
    admin.from('experience_submissions').select('submitted_by').in('submitted_by', ids),
    Promise.all(ids.map((id) => admin.auth.admin.getUserById(id))),
  ])

  const nameById = new Map<string, string | null>()
  for (const p of profilesRes.data ?? []) {
    const name = typeof p.full_name === 'string' && p.full_name.trim() ? p.full_name.trim() : null
    nameById.set(String(p.id), name)
  }

  const countById = new Map<string, number>()
  for (const row of countsRes.data ?? []) {
    const key = String(row.submitted_by)
    countById.set(key, (countById.get(key) ?? 0) + 1)
  }

  ids.forEach((id, index) => {
    const authUser = authResults[index]?.data?.user
    out.set(id, {
      userId: id,
      name: nameById.get(id) ?? null,
      email: authUser?.email ?? null,
      totalSubmissions: countById.get(id) ?? 0,
    })
  })

  return out
}
