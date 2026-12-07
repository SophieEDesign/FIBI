/** Money is stored and calculated in integer pence. Display is pounds and pence. */

export function formatGbp(pence: number): string {
  if (!Number.isInteger(pence)) {
    throw new Error('Pence must be an integer')
  }
  const sign = pence < 0 ? '-' : ''
  const abs = Math.abs(pence)
  const pounds = Math.floor(abs / 100)
  const rem = abs % 100
  return `${sign}£${pounds.toLocaleString('en-GB')}.${rem.toString().padStart(2, '0')}`
}

/** Parse a pounds string such as "12.50" into integer pence. Empty is null. */
export function poundsToPence(value: string): number | null | 'invalid' {
  const trimmed = value.trim().replace(/^£/, '')
  if (!trimmed) return null
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return 'invalid'
  const [whole, frac = ''] = trimmed.split('.')
  const pence = Number(whole) * 100 + Number(frac.padEnd(2, '0'))
  if (!Number.isSafeInteger(pence)) return 'invalid'
  return pence
}

export function penceToPoundsInput(pence: number | null | undefined): string {
  if (pence == null) return ''
  const pounds = Math.floor(pence / 100)
  const rem = pence % 100
  if (rem === 0) return String(pounds)
  return `${pounds}.${rem.toString().padStart(2, '0')}`
}
