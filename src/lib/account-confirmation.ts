import { normaliseEmail } from '@/lib/email-validation'

export function confirmsDeletion(typed: unknown, email: string | null | undefined): boolean {
  if (typeof typed !== 'string') return false
  const value = typed.trim()
  if (value === 'DELETE') return true
  return !!email && normaliseEmail(value) === normaliseEmail(email)
}
