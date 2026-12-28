/**
 * Canonical FIBI email shell — HubSpot-polished, brand-true.
 * Soft white header, slim brand-gradient rule, solid sky CTA, compliance footer.
 */

export const EMAIL_TOKENS = {
  pageBg: '#FAFAFA',
  surface: '#FFFFFF',
  text: '#171717',
  textSecondary: '#525252',
  textMuted: '#737373',
  border: '#E5E5E5',
  cta: '#2E9EE8',
  ctaHover: '#1B80C7',
  link: '#1B80C7',
  calloutBg: '#E4F4FE',
  brandGradient: 'linear-gradient(135deg, #58B8F8 0%, #C888D8 55%, #E8B808 100%)',
  fontStack:
    "Geist, -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif",
  logoUrl: 'https://www.fibi.world/fibi-mark.png',
  siteUrl: 'https://fibi.world',
} as const

const LEGACY_LOGO = /https?:\/\/(?:www\.)?fibi\.world\/logo\.png/gi

/** Swap the retired logo address in saved email HTML for the current mark. */
export function replaceLegacyLogo(html: string): string {
  return html
    .replace(/<img\b[^>]*>/gi, (tag) => {
      if (!/fibi\.world\/logo\.png/i.test(tag)) return tag
      return tag.replace(/width=(["']?)112\1(?=\s+height=(["']?)37)/i, 'width=$131$1')
    })
    .replace(LEGACY_LOGO, EMAIL_TOKENS.logoUrl)
}

export const DEFAULT_FOOTER_REASON =
  'You’re receiving this because you have a FIBI account or asked to hear from us.'

export const PREVIEW_UNSUBSCRIBE_URL = 'https://www.fibi.world/unsubscribe'
export const PREVIEW_UNSUBSCRIBE_LABEL = 'Unsubscribe (test preview)'

/** Marker used to detect content already wrapped by this shell */
export const EMAIL_LAYOUT_MARKER = 'data-fibi-email-layout="1"'

export function emailCtaButtonHtml(text: string, url: string, align: 'left' | 'center' = 'left'): string {
  const t = EMAIL_TOKENS
  return `
<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
  <tr>
    <td align="${align}" style="padding: 8px 0 24px;">
      <a href="${url}" style="display:inline-block;padding:14px 26px;background:${t.cta};color:#ffffff;text-decoration:none;border-radius:12px;font-weight:600;font-size:16px;line-height:1.25;font-family:${t.fontStack};">
        ${text}
      </a>
    </td>
  </tr>
</table>`.trim()
}

export function emailLinkStyle(): string {
  return `color: ${EMAIL_TOKENS.link}; text-decoration: underline;`
}

function extractBodyContent(html: string): string {
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
  if (bodyMatch) return bodyMatch[1].trim()
  return html.trim()
}

/**
 * Detect whether HTML is already a full wrapped FIBI email document.
 * Prefer the explicit marker; keep legacy markers so old stored HTML is not double-wrapped.
 */
export function hasEmailLayout(html: string): boolean {
  if (!html) return false
  if (html.includes(EMAIL_LAYOUT_MARKER)) return true
  if (html.includes('data-fibi-email-layout')) return true
  // Legacy shells
  if (html.includes('Made with ❤️')) return true
  if (html.includes('linear-gradient(135deg, #2E9BD6')) return true
  if (html.includes('linear-gradient(135deg, #58B8F8')) return true
  if (html.includes('linear-gradient(135deg, #2563eb')) return true
  return false
}

function getHeaderRow(): string {
  const t = EMAIL_TOKENS
  return `
<tr>
  <td style="background:${t.surface};padding:28px 32px 0;text-align:center;">
    <img src="${t.logoUrl}" alt="FIBI" width="31" height="37" style="height:37px;width:auto;display:inline-block;border:0;" />
    <div style="height:3px;margin:20px 0 0;background:${t.brandGradient};border-radius:2px;"></div>
  </td>
</tr>`.trim()
}

function getFooterTable(opts?: {
  unsubscribeUrl?: string
  footerAddress?: string
  reason?: string
  includeUnsubscribe?: boolean
  unsubscribeLabel?: string
}): string {
  const t = EMAIL_TOKENS
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || t.siteUrl
  const unsubLink = opts?.unsubscribeUrl || `${siteUrl}/unsubscribe`
  const address = opts?.footerAddress ?? process.env.EMAIL_FOOTER_ADDRESS ?? ''
  const includeUnsub = opts?.includeUnsubscribe !== false
  const reason = opts?.reason ?? DEFAULT_FOOTER_REASON

  return `
<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="600" style="max-width:600px;margin-top:8px;">
  <tr>
    <td align="center" style="padding:20px 24px;color:${t.textMuted};font-size:13px;line-height:1.5;font-family:${t.fontStack};">
      <p style="margin:0 0 10px 0;">${reason}</p>
      <p style="margin:0 0 10px 0;">
        <a href="${siteUrl}" style="color:${t.link};text-decoration:none;">fibi.world</a>
        <span style="color:${t.border};"> · </span>
        <a href="${siteUrl}/privacy" style="color:${t.textMuted};text-decoration:underline;">Privacy</a>
        <span style="color:${t.border};"> · </span>
        <a href="${siteUrl}/terms" style="color:${t.textMuted};text-decoration:underline;">Terms</a>
        ${
          includeUnsub
            ? `<span style="color:${t.border};"> · </span>
        <a href="${unsubLink}" style="color:${t.textMuted};text-decoration:underline;">${opts?.unsubscribeLabel ?? 'Unsubscribe'}</a>`
            : ''
        }
      </p>
      ${address ? `<p style="margin:0;font-size:12px;color:${t.textMuted};">${address}</p>` : ''}
    </td>
  </tr>
</table>`.trim()
}

export type WrapEmailOptions = {
  unsubscribeUrl?: string
  footerAddress?: string
  /** Override the “you’re receiving this because…” line */
  reason?: string
  /** Marketing emails include unsubscribe; transactional can omit */
  includeUnsubscribe?: boolean
  preheader?: string
  /** Test sends to an address without an account: a marked link with no token. */
  previewUnsubscribe?: boolean
}

/** Every unsubscribe link in a saved shell becomes the tokenless preview link. */
function withPreviewUnsubscribe(html: string, options: WrapEmailOptions): string {
  let found = false
  const next = html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi, (link, attrs: string, label: string) => {
    const href = attrs.match(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
    const url = href ? href[1] ?? href[2] ?? '' : ''
    const isUnsub = /unsubscribe/i.test(url) || /^\s*unsubscribe/i.test(label.replace(/<[^>]+>/g, ''))
    if (!isUnsub) return link
    found = true
    const rest = href ? attrs.replace(href[0], '') : attrs
    return `<a href="${PREVIEW_UNSUBSCRIBE_URL}"${rest}>${PREVIEW_UNSUBSCRIBE_LABEL}</a>`
  })
  if (found) return next
  const footer = getFooterTable({
    unsubscribeUrl: PREVIEW_UNSUBSCRIBE_URL,
    unsubscribeLabel: PREVIEW_UNSUBSCRIBE_LABEL,
    footerAddress: options.footerAddress,
    reason: options.reason,
  })
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, () => `${footer}</body>`) : `${html}${footer}`
}

/**
 * Wrap body HTML with the shared HubSpot-like FIBI shell.
 * If content is already wrapped, return as-is.
 */
export function wrapEmailWithLayout(
  htmlContent: string,
  options?: WrapEmailOptions
): string {
  if (!htmlContent || !htmlContent.trim()) return htmlContent
  htmlContent = replaceLegacyLogo(htmlContent)
  if (hasEmailLayout(htmlContent)) {
    if (options?.previewUnsubscribe) return withPreviewUnsubscribe(htmlContent, options)
    const unsubscribeUrl = options?.unsubscribeUrl
    if (!unsubscribeUrl) return htmlContent
    const href = unsubscribeUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    const pattern = /href=(["'])(?:https?:\/\/[^"'/]+)?\/unsubscribe\/?\1/gi
    if (pattern.test(htmlContent)) {
      return htmlContent.replace(pattern, () => `href="${href}"`)
    }
    if (htmlContent.includes(unsubscribeUrl) || htmlContent.includes(href)) return htmlContent
    // Legacy shells may have no unsubscribe link at all.
    const footer = getFooterTable({
      unsubscribeUrl: href,
      footerAddress: options?.footerAddress,
      reason: options?.reason,
    })
    return /<\/body>/i.test(htmlContent)
      ? htmlContent.replace(/<\/body>/i, () => `${footer}</body>`)
      : `${htmlContent}${footer}`
  }

  const t = EMAIL_TOKENS
  const inner = extractBodyContent(htmlContent)
  const preheader = options?.preheader
    ? `<div style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;overflow:hidden;mso-hide:all;">${options.preheader}</div>`
    : ''

  const contentRow = `
<tr>
  <td style="padding:28px 32px 36px;font-size:16px;color:${t.textSecondary};line-height:1.6;font-family:${t.fontStack};">
    ${inner}
  </td>
</tr>`.trim()

  const footer = getFooterTable({
    unsubscribeUrl: options?.previewUnsubscribe ? PREVIEW_UNSUBSCRIBE_URL : options?.unsubscribeUrl,
    unsubscribeLabel: options?.previewUnsubscribe ? PREVIEW_UNSUBSCRIBE_LABEL : undefined,
    footerAddress: options?.footerAddress,
    reason: options?.reason,
    includeUnsubscribe: options?.includeUnsubscribe,
  })

  return `
<!DOCTYPE html>
<html lang="en" ${EMAIL_LAYOUT_MARKER}>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
</head>
<body style="margin:0;padding:0;font-family:${t.fontStack};background-color:${t.pageBg};line-height:1.6;">
  ${preheader}
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color:${t.pageBg};padding:24px 0;" ${EMAIL_LAYOUT_MARKER}>
    <tr>
      <td align="center">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="600" style="max-width:600px;background-color:${t.surface};border:1px solid ${t.border};border-radius:4px;overflow:hidden;">
          ${getHeaderRow()}
          ${contentRow}
        </table>
        ${footer}
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim()
}

/** @deprecated Use hasEmailLayout */
export function hasLayout(html: string): boolean {
  return hasEmailLayout(html)
}
