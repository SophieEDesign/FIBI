/** Serialise structured data for an inline script tag. */
export function jsonLdHtml(value: unknown): { __html: string } {
  return { __html: JSON.stringify(value).replace(/</g, '\\u003c') }
}
