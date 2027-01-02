/**
 * FIBI email body templates.
 * Emit body fragments; sendEmail / wrapEmailWithLayout apply the canonical shell.
 */

import { sendEmail } from './resend'
import {
  EMAIL_TOKENS,
  emailCtaButtonHtml,
  emailLinkStyle,
  wrapEmailWithLayout,
} from './email-layout'

export interface EmailTemplateProps {
  recipientName?: string
  senderName?: string
  ctaText?: string
  ctaUrl?: string
  footerText?: string
}

const t = EMAIL_TOKENS

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '<br />')
}

function heading(html: string): string {
  return `<h1 style="margin:0 0 16px 0;font-size:26px;font-weight:600;color:${t.text};line-height:1.25;font-family:${t.fontStack};">${html}</h1>`
}

function p(html: string, extraStyle = ''): string {
  return `<p style="margin:0 0 16px 0;font-size:16px;color:${t.textSecondary};line-height:1.6;font-family:${t.fontStack};${extraStyle}">${html}</p>`
}

/**
 * Invite Email Template — body only; wrapped at send time.
 */
export function getInviteEmailTemplate({
  recipientName = 'there',
  senderName = 'A friend',
  itineraryName = 'an itinerary',
  shareUrl,
  shareType = 'copy',
  senderNote,
}: {
  recipientName?: string
  senderName?: string
  itineraryName?: string
  shareUrl: string
  shareType?: 'copy' | 'collaborate'
  senderNote?: string
}): string {
  const isCollaborate = shareType === 'collaborate'
  const ctaText = isCollaborate ? 'Open itinerary' : 'View itinerary'
  const bodyCopy = isCollaborate
    ? `${escapeHtml(senderName)} invited you to collaborate on &quot;${escapeHtml(itineraryName)}&quot;. You can view and edit it together.`
    : `${escapeHtml(senderName)} shared &quot;${escapeHtml(itineraryName)}&quot; with you. You can view it and add a copy to your account if you like.`
  const noteBlock = senderNote?.trim()
    ? `<div style="margin:0 0 20px 0;padding:16px;background:${t.calloutBg};border-radius:8px;border-left:3px solid ${t.cta};"><p style="margin:0;font-size:15px;color:${t.textSecondary};line-height:1.6;">${escapeHtml(senderNote.trim())}</p><p style="margin:8px 0 0 0;font-size:12px;color:${t.textMuted};">— ${escapeHtml(senderName)}</p></div>`
    : ''

  const body = `
${heading(`Hi ${escapeHtml(recipientName)},`)}
${p(bodyCopy)}
${noteBlock}
${p(isCollaborate ? 'Use the button below to open the itinerary.' : 'Use the button below to open the itinerary.')}
${emailCtaButtonHtml(ctaText, shareUrl, 'center')}
${p(
  `If the button does not work, copy this link into your browser:<br /><a href="${shareUrl}" style="${emailLinkStyle()}word-break:break-all;">${shareUrl}</a>`,
  'font-size:14px;color:' + t.textMuted + ';'
)}
${p('This link was sent via FIBI (fibi.world). If you did not expect this email, you can ignore it.', 'font-size:12px;color:' + t.textMuted + ';')}
`.trim()

  return wrapEmailWithLayout(body, {
    preheader: isCollaborate
      ? 'Open the link to view and edit the itinerary.'
      : 'Open the link to view the itinerary.',
    includeUnsubscribe: false,
    reason: 'This message was sent because someone shared a trip with you on FIBI.',
  })
}

export function getInviteEmailPlainText({
  recipientName = 'there',
  senderName = 'A friend',
  itineraryName = 'an itinerary',
  shareUrl,
  shareType = 'copy',
  senderNote,
}: {
  recipientName?: string
  senderName?: string
  itineraryName?: string
  shareUrl: string
  shareType?: 'copy' | 'collaborate'
  senderNote?: string
}): string {
  const isCollaborate = shareType === 'collaborate'
  const lines = [
    `Hi ${recipientName},`,
    '',
    isCollaborate
      ? `${senderName} invited you to collaborate on "${itineraryName}". You can view and edit it together.`
      : `${senderName} shared "${itineraryName}" with you. You can view it and add a copy to your account if you like.`,
    ...(senderNote?.trim()
      ? ['', `Message from ${senderName}:`, senderNote.trim(), '']
      : []),
    'Open the itinerary:',
    shareUrl,
    '',
    'This link was sent via FIBI (fibi.world). If you did not expect this email, you can ignore it.',
  ]
  return lines.join('\n')
}

export function getWelcomeEmailTemplate({
  recipientName = 'there',
}: {
  recipientName?: string
}): string {
  const body = `
${heading('Welcome to FIBI')}
${p(`Hi ${escapeHtml(recipientName)},`)}
${p('FIBI helps you discover, save and plan experiences you don&apos;t want to forget.')}
${p('Here&apos;s how to start:')}
<ul style="margin:0 0 20px 0;padding-left:20px;color:${t.textSecondary};font-size:16px;line-height:1.6;">
  <li style="margin-bottom:8px;">Add one place you&apos;ve saved recently</li>
  <li style="margin-bottom:8px;">Create a trip</li>
  <li>Keep building from there</li>
</ul>
${emailCtaButtonHtml('Open FIBI', 'https://fibi.world/app', 'left')}
${p('If anything feels confusing, just reply to this email.', 'font-size:14px;color:' + t.textMuted + ';')}
`.trim()

  return wrapEmailWithLayout(body, {
    preheader: 'Start saving places and planning your next adventure',
  })
}

export function getPasswordResetEmailTemplate({
  recipientName = 'there',
  resetUrl,
}: {
  recipientName?: string
  resetUrl: string
}): string {
  const body = `
${heading('Reset your password')}
${p(`Hi ${escapeHtml(recipientName)},`)}
${p('We received a request to reset your password. Use the button below to create a new one.')}
${emailCtaButtonHtml('Reset password', resetUrl, 'left')}
${p(
  `Or copy this link into your browser:<br /><a href="${resetUrl}" style="${emailLinkStyle()}word-break:break-all;">${resetUrl}</a>`,
  'font-size:14px;color:' + t.textMuted + ';'
)}
${p('If you didn&apos;t ask for this, you can ignore this email. Your password won&apos;t change.', 'font-size:14px;')}
${p('This link expires in 1 hour.', 'font-size:13px;color:' + t.textMuted + ';')}
`.trim()

  return wrapEmailWithLayout(body, {
    preheader: 'Reset your FIBI password',
    includeUnsubscribe: false,
    reason: 'This message was sent because a password reset was requested for your FIBI account.',
  })
}

export async function sendInviteEmail({
  to,
  recipientName,
  senderName,
  itineraryName,
  shareUrl,
  shareType = 'copy',
  senderNote,
}: {
  to: string | string[]
  recipientName?: string
  senderName?: string
  itineraryName?: string
  shareUrl: string
  shareType?: 'copy' | 'collaborate'
  senderNote?: string
}) {
  const html = getInviteEmailTemplate({
    recipientName,
    senderName,
    itineraryName,
    shareUrl,
    shareType,
    senderNote,
  })

  const text = getInviteEmailPlainText({
    recipientName,
    senderName,
    itineraryName,
    shareUrl,
    shareType,
    senderNote,
  })

  const name = senderName || 'Someone'
  const subject =
    shareType === 'collaborate'
      ? `[FIBI] ${name} invited you to collaborate on an itinerary`
      : `[FIBI] ${name} shared an itinerary with you`

  return sendEmail({
    to,
    subject,
    html,
    text,
    from: 'FIBI <hello@fibi.world>',
    skipUnsubscribeHeaders: true,
  })
}

export async function sendWelcomeEmail({
  to,
  recipientName,
}: {
  to: string | string[]
  recipientName?: string
}) {
  const html = getWelcomeEmailTemplate({ recipientName })

  return sendEmail({
    to,
    subject: 'Welcome to FIBI',
    html,
    from: 'Sophie at FIBI <hello@fibi.world>',
  })
}

export function getConfirmEmailTemplate({ confirmUrl }: { confirmUrl: string }): string {
  const body = `
${heading('Confirm your email')}
${p('Thanks for signing up to FIBI. Confirm your email so we know this address is yours.')}
${emailCtaButtonHtml('Confirm email', confirmUrl, 'left')}
${p(
  `Or copy this link into your browser:<br /><a href="${confirmUrl}" style="${emailLinkStyle()}word-break:break-all;">${confirmUrl}</a>`,
  'font-size:14px;color:' + t.textMuted + ';'
)}
`.trim()

  return body
}

export async function sendConfirmEmail({
  to,
  confirmUrl,
}: {
  to: string | string[]
  confirmUrl: string
}) {
  const html = getConfirmEmailTemplate({ confirmUrl })
  return sendEmail({
    to,
    subject: 'Confirm your email – FIBI',
    html,
    from: 'FIBI <hello@fibi.world>',
    transactional: true,
    preheader: 'One tap to confirm your email',
    footerReason: 'This message was sent because a FIBI account was created with this address.',
  })
}

export async function sendPasswordResetEmail({
  to,
  recipientName,
  resetUrl,
}: {
  to: string | string[]
  recipientName?: string
  resetUrl: string
}) {
  const html = getPasswordResetEmailTemplate({ recipientName, resetUrl })

  return sendEmail({
    to,
    subject: 'Reset your FIBI password',
    html,
    from: 'FIBI <hello@fibi.world>',
    transactional: true,
    skipUnsubscribeHeaders: true,
    preheader: 'Reset your FIBI password',
    footerReason: 'This message was sent because a password reset was requested for your FIBI account.',
  })
}

export function getMagicLinkEmailTemplate({ loginUrl }: { loginUrl: string }): string {
  const safeUrl = escapeHtml(loginUrl)
  return `
${heading('Sign in to FIBI')}
${p('Use the button below to open your account.')}
${emailCtaButtonHtml('Sign in', safeUrl, 'left')}
${p(
  `Or copy this link into your browser:<br /><a href="${safeUrl}" style="${emailLinkStyle()}word-break:break-all;">${safeUrl}</a>`,
  'font-size:14px;color:' + t.textMuted + ';'
)}
${p('This link expires shortly. If you didn&apos;t ask for it, you can ignore this email.', 'font-size:14px;')}
`.trim()
}

export function getMagicLinkEmailText(loginUrl: string): string {
  return [
    'Sign in to FIBI',
    '',
    'Use this link to open your account:',
    loginUrl,
    '',
    "This link expires shortly. If you didn't ask for it, you can ignore this email.",
  ].join('\n')
}

export async function sendMagicLinkEmail({
  to,
  loginUrl,
}: {
  to: string | string[]
  loginUrl: string
}) {
  return sendEmail({
    to,
    subject: 'Your FIBI sign-in link',
    html: getMagicLinkEmailTemplate({ loginUrl }),
    text: getMagicLinkEmailText(loginUrl),
    from: 'FIBI <hello@fibi.world>',
    transactional: true,
    preheader: 'One tap to open your account',
    footerReason: 'This message was sent because a sign-in link was requested for this address.',
  })
}

// --- Admin onboarding emails (body fragments; wrapped at send) ---

export const ADMIN_WELCOME_EMAIL_SUBJECT = "You're in. Let's start properly"

export function getAdminWelcomeEmailHtml(): string {
  return `
${heading('Welcome to FIBI')}
${p('FIBI helps you discover, save and plan experiences you don&apos;t want to forget.')}
${p('Here&apos;s how to start:')}
<ol style="margin:0 0 20px 0;padding-left:20px;color:${t.textSecondary};font-size:16px;line-height:1.6;">
  <li style="margin-bottom:8px;">Add one place you&apos;ve saved recently</li>
  <li style="margin-bottom:8px;">Create a trip</li>
  <li>Keep building from there</li>
</ol>
${emailCtaButtonHtml('Open FIBI', 'https://fibi.world/login', 'left')}
${p('If anything feels confusing, just reply to this email.', 'font-size:14px;color:' + t.textMuted + ';')}
`.trim()
}

export const NUDGE_FIRST_PLACE_SUBJECT = 'Add your first place to FIBI'

export function getNudgeFirstPlaceEmailHtml(): string {
  return `
${heading('Add your first place')}
${p('FIBI is ready for you. Save an experience you&apos;ve had on your list (from Instagram, TikTok, or anywhere) and see it in one calm place.')}
${emailCtaButtonHtml('Open FIBI', 'https://fibi.world/app', 'left')}
${p('If you have any questions, just reply to this email.', 'font-size:14px;color:' + t.textMuted + ';')}
`.trim()
}

export const NUDGE_NICE_START_SUBJECT = 'Nice start — keep building your list'

export function getNudgeNiceStartEmailHtml(): string {
  return `
${heading('Nice start')}
${p('You&apos;ve added places to FIBI. Create a trip to group them, or keep saving — your list, your way.')}
${emailCtaButtonHtml('Open FIBI', 'https://fibi.world/app', 'left')}
${p('Reply to this email if you need anything.', 'font-size:14px;color:' + t.textMuted + ';')}
`.trim()
}

export const FOUNDING_FOLLOWUP_EMAIL_SUBJECT =
  'You joined FIBI recently — can I ask you something?'

export function getFoundingFollowupEmailHtml(): string {
  return `
${heading('Quick question')}
${p('I noticed you joined FIBI recently — thank you.')}
${p('I&apos;m still shaping the product and would genuinely love to know:')}
${p('<strong style="color:' + t.text + ';">What made you sign up?</strong>')}
${p('Was there something specific that frustrates you about planning trips?')}
${p('You can just reply to this email — I read every response.')}
${p('– Sophie', 'color:' + t.text + ';')}
`.trim()
}

// --- Service emails (body fragments; sent as transactional) ---

export const GETTING_STARTED_EMAIL_SUBJECT = 'Getting started with FIBI'

export function getGettingStartedEmailHtml(siteUrl: string): string {
  const base = siteUrl.replace(/\/+$/, '')
  return `
${heading('Your FIBI account is ready')}
${p('FIBI keeps the places you find in one calm place, so you can come back to them and plan a trip.')}
${p(`<strong style="color:${t.text};">Save a place from TikTok or Instagram</strong>`)}
<ul style="margin:0 0 20px 0;padding-left:20px;color:${t.textSecondary};font-size:16px;line-height:1.6;">
  <li style="margin-bottom:8px;">Copy the link to the post, open FIBI and paste it in.</li>
  <li>If FIBI is on your phone&apos;s home screen and shows in your share sheet, tap Share and choose FIBI.</li>
</ul>
${emailCtaButtonHtml('Add a place', `${base}/app/add`, 'left')}
${p(`You can also look through <a href="${base}/collections" style="${emailLinkStyle()}">ready-made boards</a> to see how places fit together.`)}
`.trim()
}

export function getGettingStartedEmailText(siteUrl: string): string {
  const base = siteUrl.replace(/\/+$/, '')
  return [
    'Your FIBI account is ready',
    '',
    'FIBI keeps the places you find in one calm place, so you can come back to them and plan a trip.',
    '',
    'Save a place from TikTok or Instagram:',
    '- Copy the link to the post, open FIBI and paste it in.',
    "- If FIBI is on your phone's home screen and shows in your share sheet, tap Share and choose FIBI.",
    '',
    `Add a place: ${base}/app/add`,
    `Ready-made boards: ${base}/collections`,
  ].join('\n')
}

export async function sendMailingListConfirmEmail({
  to,
  confirmUrl,
}: {
  to: string
  confirmUrl: string
}) {
  const body = `
${heading('Confirm your subscription')}
${p('Someone asked to get occasional FIBI updates at this address. If that was you, confirm below.')}
${emailCtaButtonHtml('Confirm subscription', confirmUrl, 'left')}
${p(
  `Or copy this link into your browser:<br /><a href="${confirmUrl}" style="${emailLinkStyle()}word-break:break-all;">${confirmUrl}</a>`,
  'font-size:14px;color:' + t.textMuted + ';'
)}
${p('If you didn&apos;t ask for this, you can ignore this email. You won&apos;t be added to the list.', 'font-size:14px;')}
`.trim()

  return sendEmail({
    to,
    subject: 'Confirm your FIBI subscription',
    html: body,
    text: [
      'Confirm your subscription',
      '',
      'Someone asked to get occasional FIBI updates at this address. If that was you, confirm here:',
      confirmUrl,
      '',
      "If you didn't ask for this, you can ignore this email. You won't be added to the list.",
    ].join('\n'),
    from: 'FIBI <hello@fibi.world>',
    transactional: true,
    preheader: 'One step left to join the FIBI list',
    footerReason: 'This message was sent because this address was entered on the FIBI updates form.',
  })
}
