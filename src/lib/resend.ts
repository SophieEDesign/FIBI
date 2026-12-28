import { Resend } from 'resend'
import { DEFAULT_FOOTER_REASON, wrapEmailWithLayout } from '@/lib/email-layout'
import { decodeHtmlEntities, htmlToPlainText } from '@/lib/email-plain-text'
import { getEmailFooterAddress } from '@/lib/site-settings'
import { buildUnsubscribeApiUrl, buildUnsubscribeUrl } from '@/lib/unsubscribe-token'

/**
 * Initialize Resend client
 * Uses RESEND_API_KEY from environment variables
 */
export function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY

  if (!apiKey) {
    throw new Error('RESEND_API_KEY is not set in environment variables')
  }

  return new Resend(apiKey)
}

/**
 * Strip control characters and zero-width/invisible chars that Resend rejects.
 * Keeps normal printable ASCII and common email chars (e.g. + in user+tag@domain.com).
 */
function sanitizeEmailAddress(s: string): string {
  return s.replace(/[\0-\x1F\x7F\u200B-\u200D\uFEFF]/g, '').trim()
}

/**
 * Normalize recipient(s) for Resend: must be "email@example.com" or "Name <email@example.com>".
 * Trims whitespace, strips control/invisible chars, and filters out empty entries.
 */
function normalizeTo(to: string | string[]): string[] {
  const arr = Array.isArray(to) ? to : [to]
  const normalized = arr
    .map((entry) => (typeof entry === 'string' ? sanitizeEmailAddress(entry) : ''))
    .filter((entry) => entry.length > 0)
  if (normalized.length === 0) {
    throw new Error('Invalid `to` field. At least one valid email address is required (e.g. email@example.com or Name <email@example.com>).')
  }
  return normalized
}

/**
 * Send an email using Resend.
 * All HTML emails are wrapped with the shared FIBI shell (soft header, brand rule, compliance footer)
 * unless they already include the layout marker.
 * Optional text: when provided, sends multipart (text + html) for better deliverability.
 * Pass userId for marketing/lifecycle sends to attach tokenized unsubscribe + List-Unsubscribe headers.
 */
export async function sendEmail({
  to,
  subject,
  html,
  text,
  from = 'hello@fibi.world',
  replyTo,
  userId,
  unsubscribeUrl: unsubscribeUrlOverride,
  listUnsubscribeUrl,
  skipUnsubscribeHeaders = false,
  transactional = false,
  footerReason,
  preheader,
  idempotencyKey,
  plainTextFromHtml = false,
  previewUnsubscribe = false,
}: {
  to: string | string[]
  subject: string
  html: string
  text?: string
  from?: string
  replyTo?: string
  /** When set, footer + List-Unsubscribe use a signed per-user link. */
  userId?: string
  unsubscribeUrl?: string
  /** One-click API endpoint for the List-Unsubscribe header (mailing-list recipients). */
  listUnsubscribeUrl?: string
  /** Skip List-Unsubscribe (e.g. pure transactional like password reset). */
  skipUnsubscribeHeaders?: boolean
  /** Service email: keep the footer address, leave out unsubscribe links and headers. */
  transactional?: boolean
  footerReason?: string
  preheader?: string
  /** Resend drops repeats of the same key for 24 hours. */
  idempotencyKey?: string
  /** Build the text part from the final wrapped HTML, footer included. */
  plainTextFromHtml?: boolean
  /** Test sends only: show a marked unsubscribe link with no token or List-Unsubscribe header. */
  previewUnsubscribe?: boolean
}) {
  try {
    const toList = normalizeTo(to)
    const resend = getResendClient()
    const footerAddress = await getEmailFooterAddress()

    const preview = previewUnsubscribe && !transactional
    let unsubscribeUrl = transactional || preview ? undefined : unsubscribeUrlOverride
    let listUnsubApi = transactional || preview ? undefined : listUnsubscribeUrl
    if (userId && !skipUnsubscribeHeaders && !transactional && !preview) {
      try {
        unsubscribeUrl = unsubscribeUrl ?? buildUnsubscribeUrl(userId)
        listUnsubApi = listUnsubApi ?? buildUnsubscribeApiUrl(userId)
      } catch (err) {
        console.error('[sendEmail] Could not build unsubscribe token; marketing email not sent:', err)
        throw new Error('Marketing email not sent: the unsubscribe link could not be created.')
      }
    }

    const wrappedHtml = wrapEmailWithLayout(html, {
      footerAddress,
      unsubscribeUrl,
      preheader,
      ...(footerReason && { reason: footerReason }),
      ...(transactional && { includeUnsubscribe: false }),
      ...(preview && { previewUnsubscribe: true }),
    })

    const headers: Record<string, string> = {}
    if (listUnsubApi && !skipUnsubscribeHeaders) {
      headers['List-Unsubscribe'] = `<${listUnsubApi}>`
      headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click'
    }

    let plainText = text
    if (!plainText && plainTextFromHtml) {
      plainText = htmlToPlainText(wrappedHtml)
      const flat = plainText.replace(/\s+/g, ' ')
      const missing = [footerReason || DEFAULT_FOOTER_REASON, footerAddress]
        .map((part) => decodeHtmlEntities(part.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim())
        .filter((part) => part && !flat.includes(part))
      if (missing.length) plainText = `${plainText}\n\n${missing.join('\n')}`.trim()
    }
    if (plainText && unsubscribeUrl && !plainText.includes(unsubscribeUrl)) {
      plainText = `${plainText}\n\nUnsubscribe: ${unsubscribeUrl}`
    }
    if (plainText && transactional && footerAddress && !plainText.includes(footerAddress)) {
      plainText = `${plainText}\n\n${footerAddress}`
    }

    const payload = {
      from,
      to: toList,
      subject,
      html: wrappedHtml,
      ...(plainText && { text: plainText }),
      ...(replyTo && { reply_to: replyTo }),
      ...(Object.keys(headers).length > 0 && { headers }),
    }
    const { data, error } = idempotencyKey
      ? await resend.emails.send(payload, { idempotencyKey })
      : await resend.emails.send(payload)

    if (error) {
      console.error('Resend error:', error)
      throw new Error(`Failed to send email: ${error.message}`)
    }

    return data as { id?: string } | undefined
  } catch (error) {
    console.error('Error sending email:', error)
    throw error
  }
}

/**
 * Send a plain text email
 */
export async function sendTextEmail({
  to,
  subject,
  text,
  from = 'hello@fibi.world',
  replyTo,
}: {
  to: string | string[]
  subject: string
  text: string
  from?: string
  replyTo?: string
}) {
  try {
    const toList = normalizeTo(to)
    const resend = getResendClient()
    
    const { data, error } = await resend.emails.send({
      from,
      to: toList,
      subject,
      text,
      ...(replyTo && { reply_to: replyTo }),
    })
    
    if (error) {
      console.error('Resend error:', error)
      throw new Error(`Failed to send email: ${error.message}`)
    }
    
    return data
  } catch (error) {
    console.error('Error sending email:', error)
    throw error
  }
}
