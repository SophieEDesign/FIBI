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

/** Whole pounds, for ranges. Avoids false precision on estimates. */
export function formatGbpWhole(pence: number): string {
  const sign = pence < 0 ? '-' : ''
  return `${sign}£${Math.round(Math.abs(pence) / 100).toLocaleString('en-GB')}`
}

/**
 * "£54 to £75" for a range, "£54.20" for an exact figure.
 * Ranges round the low end down and the high end up, so the real cost is never outside them.
 */
export function formatPriceRange(lowPence: number, highPence: number): string {
  if (lowPence === 0 && highPence === 0) return 'Free'
  if (lowPence === highPence) return formatGbp(lowPence)
  const low = Math.floor(lowPence / 100)
  const high = Math.ceil(highPence / 100)
  if (low === high) return `£${low.toLocaleString('en-GB')}`
  return `£${low.toLocaleString('en-GB')} to £${high.toLocaleString('en-GB')}`
}
