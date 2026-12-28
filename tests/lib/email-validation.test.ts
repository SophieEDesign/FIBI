import { describe, expect, it, vi } from 'vitest'
import { isValidEmail, normaliseEmail } from '@/lib/email-validation'
import { inviteCollaborator } from '@/lib/collaborator-invite'

describe('email validation', () => {
  it('trims and lowercases', () => {
    expect(normaliseEmail('  Sam@Example.COM ')).toBe('sam@example.com')
  })

  it('accepts ordinary addresses', () => {
    expect(isValidEmail('sam@btinternet.com')).toBe(true)
    expect(isValidEmail(' Sam.Lee+trips@mail.example.co.uk ')).toBe(true)
  })

  it('rejects malformed addresses', () => {
    for (const value of [
      'sam@btinternet..com',
      '.sam@example.com',
      'sam.@example.com',
      'sa..m@example.com',
      'sam@.example.com',
      'sam@example.com.',
      'sam@example',
      'sam@example.c',
      's am@example.com',
      'sam@@example.com',
      '@example.com',
      `${'a'.repeat(65)}@example.com`,
      `sam@${'a.'.repeat(130)}com`,
      '',
    ]) {
      expect(isValidEmail(value), value).toBe(false)
    }
  })
})

describe('inviteCollaborator', () => {
  const owner = { id: 'owner', email: 'Owner@Example.com' }
  const client = (rows: object[], insertError: object | null = null) => {
    const insert = vi.fn(async () => ({ error: insertError }))
    const from = () => ({ select: () => ({ eq: async () => ({ data: rows }) }), insert })
    return { supabase: { from } as never, insert }
  }

  it('stores a normalised invite', async () => {
    const { supabase, insert } = client([])
    expect(await inviteCollaborator(supabase, { itineraryId: 't1', email: ' Sam@Example.com', owner })).toBe('invited')
    expect(insert).toHaveBeenCalledWith({ itinerary_id: 't1', invited_email: 'sam@example.com', invited_by: 'owner' })
  })

  it('skips the owner and existing collaborators', async () => {
    const { supabase, insert } = client([
      { user_id: null, invited_email: 'Sam@example.com' },
      { user_id: 'u2', invited_email: null },
    ])
    const lookupEmail = async () => 'jo@example.com'
    for (const email of ['owner@example.com', 'sam@example.com', 'JO@example.com']) {
      expect(await inviteCollaborator(supabase, { itineraryId: 't1', email, owner, lookupEmail })).toBe('already_invited')
    }
    expect(insert).not.toHaveBeenCalled()
  })

  it('treats a racing duplicate as already invited', async () => {
    const { supabase } = client([], { code: '23505' })
    expect(await inviteCollaborator(supabase, { itineraryId: 't1', email: 'sam@example.com', owner })).toBe(
      'already_invited'
    )
  })
})
