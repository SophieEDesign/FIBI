import type { SupabaseClient } from '@supabase/supabase-js'
import { getAdminSupabase } from '@/lib/admin'
import { normaliseEmail } from '@/lib/email-validation'

export const ALREADY_INVITED = 'Already invited'

type JoinedEmailLookup = (userId: string) => Promise<string | null>

async function lookupUserEmail(userId: string): Promise<string | null> {
  try {
    const { data } = await getAdminSupabase().auth.admin.getUserById(userId)
    return data.user?.email ?? null
  } catch {
    return null
  }
}

/** Records an email invite unless that person is the owner or already on the plan. */
export async function inviteCollaborator(
  supabase: SupabaseClient,
  opts: {
    itineraryId: string
    email: string
    owner: { id: string; email?: string | null }
    lookupEmail?: JoinedEmailLookup
  }
): Promise<'invited' | 'already_invited'> {
  const email = normaliseEmail(opts.email)
  if (opts.owner.email && normaliseEmail(opts.owner.email) === email) return 'already_invited'

  const { data } = await supabase
    .from('itinerary_collaborators')
    .select('user_id, invited_email')
    .eq('itinerary_id', opts.itineraryId)
  const existing = (data ?? []) as Array<{ user_id: string | null; invited_email: string | null }>

  if (existing.some((row) => row.invited_email && normaliseEmail(row.invited_email) === email)) {
    return 'already_invited'
  }

  // People who joined from a link are stored by user id only.
  const joined = existing.filter((row) => row.user_id && row.user_id !== opts.owner.id)
  const lookup = opts.lookupEmail ?? lookupUserEmail
  const joinedEmails = await Promise.all(joined.map((row) => lookup(row.user_id!)))
  if (joinedEmails.some((value) => value && normaliseEmail(value) === email)) return 'already_invited'

  const { error } = await supabase.from('itinerary_collaborators').insert({
    itinerary_id: opts.itineraryId,
    invited_email: email,
    invited_by: opts.owner.id,
  })
  if (error?.code === '23505') return 'already_invited'
  if (error) console.error('Error creating collaborator invite:', error)
  return 'invited'
}
