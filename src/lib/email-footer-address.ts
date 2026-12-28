/** Checks whether the email footer address is a usable postal address. Safe in the browser. */

export const MISSING_FOOTER_MESSAGE =
  'Add your business name and full postal address in Settings before sending marketing email.'

export const FOOTER_ADDRESS_RULE =
  'Use your business name with a full postal address that includes a building number, a PO Box or a postcode.'

const UK_POSTCODE = /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i
const PLACEHOLDER_WORDS =
  /\b(BUSINESS\s+NAME|POSTAL\s+ADDRESS|YOUR\s+ADDRESS|YOUR\s+BUSINESS|FULL\s+ADDRESS|COMPANY\s+NAME|TODO|TO-DO|TBC|TBA|PLACEHOLDER|XXX+|LOREM)\b/i
// A standalone building, street or PO Box number, such as 12, 4B or 10-12.
const BUILDING_NUMBER = /(^|[\s,#/(-])\d{1,5}[A-Z]?(?=$|[\s,./)-])/i

export type FooterAddressCheck = { ok: boolean; reason?: string }

export function checkFooterAddress(value: string | null | undefined): FooterAddressCheck {
  const address = (value ?? '').trim()
  if (!address) return { ok: false, reason: 'Add your business name and full postal address.' }
  if (/[[\]]/.test(address) || PLACEHOLDER_WORDS.test(address)) {
    return { ok: false, reason: 'Replace the placeholder text with your real address.' }
  }
  const hasLetters = /[a-z]/i.test(address)
  if (!hasLetters || (!UK_POSTCODE.test(address) && !BUILDING_NUMBER.test(address))) {
    return { ok: false, reason: 'Add a street or building number, a PO Box, or a postcode.' }
  }
  return { ok: true }
}
