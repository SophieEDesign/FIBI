/**
 * Structured email modules for the HubSpot-style drag-drop builder.
 * Always compile to html_content for Resend.
 */

import { EMAIL_TOKENS, emailCtaButtonHtml, replaceLegacyLogo } from '@/lib/email-layout'

export type EmailModuleType = 'heading' | 'text' | 'image' | 'button' | 'divider' | 'spacer'

export type EmailModule = {
  id: string
  type: EmailModuleType
  heading?: string
  html?: string
  src?: string
  alt?: string
  label?: string
  url?: string
  height?: number
}

export const MODULE_PALETTE: { type: EmailModuleType; label: string; hint: string }[] = [
  { type: 'heading', label: 'Heading', hint: 'Section title' },
  { type: 'text', label: 'Text', hint: 'Paragraphs' },
  { type: 'image', label: 'Image', hint: 'By URL' },
  { type: 'button', label: 'Button', hint: 'Sky CTA' },
  { type: 'divider', label: 'Divider', hint: 'Thin rule' },
  { type: 'spacer', label: 'Spacer', hint: 'Breathing room' },
]

export function newModuleId(): string {
  return `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

export function createModule(type: EmailModuleType): EmailModule {
  const id = newModuleId()
  switch (type) {
    case 'heading':
      return { id, type, heading: 'Your heading' }
    case 'text':
      return {
        id,
        type,
        html: '<p>Write something calm and clear.</p>',
      }
    case 'image':
      return { id, type, src: 'https://www.fibi.world/fibi-mark.png', alt: 'FIBI' }
    case 'button':
      return { id, type, label: 'Open FIBI', url: 'https://fibi.world/app' }
    case 'divider':
      return { id, type }
    case 'spacer':
      return { id, type, height: 24 }
  }
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

export function moduleToHtml(mod: EmailModule): string {
  const t = EMAIL_TOKENS
  switch (mod.type) {
    case 'heading':
      return `<h1 style="margin:0 0 16px;font-size:26px;font-weight:600;color:${t.text};line-height:1.25;font-family:${t.fontStack};">${escapeAttr(mod.heading || '')}</h1>`
    case 'text':
      return `<div style="margin:0 0 16px;font-size:16px;color:${t.textSecondary};line-height:1.6;font-family:${t.fontStack};">${mod.html || ''}</div>`
    case 'image': {
      const src = replaceLegacyLogo(mod.src?.trim() ?? '')
      if (!src) return ''
      return `<p style="margin:0 0 16px;text-align:center;"><img src="${escapeAttr(src)}" alt="${escapeAttr(mod.alt || '')}" style="max-width:100%;height:auto;border-radius:8px;" /></p>`
    }
    case 'button':
      return emailCtaButtonHtml(
        mod.label || 'Open FIBI',
        mod.url || 'https://fibi.world',
        'left'
      )
    case 'divider':
      return `<hr style="border:none;border-top:1px solid ${t.border};margin:20px 0;" />`
    case 'spacer':
      return `<div style="height:${Math.max(8, mod.height ?? 24)}px;line-height:${Math.max(8, mod.height ?? 24)}px;font-size:1px;">&nbsp;</div>`
  }
}

export function modulesToHtml(modules: EmailModule[]): string {
  return modules.map(moduleToHtml).filter(Boolean).join('\n')
}

/** Best-effort parse of legacy HTML into a single text module */
export function htmlToModules(html: string | null | undefined): EmailModule[] {
  const trimmed = (html || '').trim()
  if (!trimmed) return [createModule('text')]
  return [
    {
      id: newModuleId(),
      type: 'text',
      html: trimmed,
    },
  ]
}

export function isEmailModules(value: unknown): value is EmailModule[] {
  return (
    Array.isArray(value) &&
    value.every(
      (m) =>
        m &&
        typeof m === 'object' &&
        typeof (m as EmailModule).id === 'string' &&
        typeof (m as EmailModule).type === 'string'
    )
  )
}
