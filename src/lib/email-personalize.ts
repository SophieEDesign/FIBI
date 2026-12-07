/**
 * Merge tags for marketing/lifecycle emails.
 * Supported: {first_name} / {{first_name}}
 */

export function firstNameFromFullName(fullName: string | null | undefined): string {
  const trimmed = typeof fullName === 'string' ? fullName.trim() : ''
  if (!trimmed) return 'there'
  const first = trimmed.split(/\s+/)[0]
  return first || 'there'
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Replace personalisation tokens in subject or HTML body.
 * Names are HTML-escaped so profile names cannot inject markup.
 */
export function personalizeEmailContent(
  content: string,
  vars: { fullName?: string | null; firstName?: string | null }
): string {
  if (!content) return content
  const first = escapeHtml(firstNameFromFullName(vars.firstName ?? vars.fullName))
  // Double-brace first so {{first_name}} is not partially matched by {first_name}
  return content.replaceAll('{{first_name}}', first).replaceAll('{first_name}', first)
}
