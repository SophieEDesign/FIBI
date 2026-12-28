export type BoardClaimInput = {
  claimant_name: string
  claimant_email: string
  claimant_handle: string | null
  message: string | null
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function cleanText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim().replace(/\s+/g, ' ')
  if (!trimmed) return null
  return trimmed.slice(0, maxLen)
}

export function isValidClaimEmail(email: string): boolean {
  const trimmed = email.trim()
  return trimmed.length >= 3 && trimmed.length <= 254 && EMAIL_RE.test(trimmed)
}

export function sanitizeBoardClaimInput(
  raw: Record<string, unknown>
): { ok: true; data: BoardClaimInput } | { ok: false; error: string } {
  const name = cleanText(raw.claimant_name, 80)
  if (!name || name.length < 1) {
    return { ok: false, error: 'Enter your name.' }
  }

  const emailRaw = typeof raw.claimant_email === 'string' ? raw.claimant_email.trim() : ''
  if (!isValidClaimEmail(emailRaw)) {
    return { ok: false, error: 'Enter a valid email address.' }
  }

  const handle = cleanText(raw.claimant_handle, 80)
  const message = cleanText(raw.message, 800)

  return {
    ok: true,
    data: {
      claimant_name: name,
      claimant_email: emailRaw.toLowerCase(),
      claimant_handle: handle,
      message,
    },
  }
}

export function sanitizeBoardCreditInput(raw: Record<string, unknown>): {
  public_credit_label: string | null
  public_credit_handle: string | null
  public_credit_approved: boolean
  claim_enabled: boolean
} {
  const label = cleanText(raw.public_credit_label, 80)
  const handle = cleanText(raw.public_credit_handle, 80)
  const approved = raw.public_credit_approved === true && !!label
  return {
    public_credit_label: label,
    public_credit_handle: handle,
    public_credit_approved: approved,
    claim_enabled: raw.claim_enabled === true,
  }
}
