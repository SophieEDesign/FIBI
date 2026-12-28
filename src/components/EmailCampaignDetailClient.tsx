'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { FooterAddressWarning } from '@/components/admin/EmailSafetyBanners'
import { checkFooterAddress } from '@/lib/email-footer-address'
import { useRouter } from 'next/navigation'
import DOMPurify from 'dompurify'
import { wrapEmailWithLayout } from '@/lib/email-layout'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'
import AudienceConditionsForm from '@/components/admin/AudienceConditionsForm'
import EmailModuleBuilder from '@/components/admin/EmailModuleBuilder'
import {
  type ConditionsForm,
  conditionsToForm,
  formToConditions,
} from '@/lib/email-conditions'
import {
  createModule,
  htmlToModules,
  isEmailModules,
  type EmailModule,
} from '@/lib/email-modules'
import {
  audienceFromFilters,
  CAMPAIGN_AUDIENCE_LABELS,
  isPartlySent,
  isStuckSending,
  parseCampaignAudience,
  type CampaignAudience,
} from '@/lib/campaign-options'

interface Campaign {
  id: string
  name: string
  template_slug: string
  segment_id: string | null
  filters: Record<string, unknown> | null
  status: string
  scheduled_at: string | null
  started_at: string | null
  completed_at: string | null
  audience_count: number
  sent_count: number
  failed_count: number
  opened_count: number
  clicked_count: number
  bounced_count: number
  complained_count?: number
  unsubscribed_count: number
  subject: string | null
  preview_text: string | null
  from_name: string | null
  from_email: string | null
  reply_to?: string | null
  html_content?: string | null
  modules_json?: EmailModule[] | null
  created_at?: string
}

interface TemplateOption {
  slug: string
  name: string
  subject: string
}

interface SegmentOption {
  id: string
  name: string
}

type SetupPanel = 'details' | 'recipients' | 'send' | 'schedule' | null
type ViewMode = 'edit' | 'review' | 'report'

function pct(n: number, d: number): string {
  if (d <= 0) return '—'
  return `${((n / d) * 100).toFixed(1)}%`
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'sent':
      return 'bg-emerald-100 text-emerald-800'
    case 'scheduled':
      return 'bg-sky-100 text-sky-800'
    case 'sending':
      return 'bg-amber-100 text-amber-800'
    case 'failed':
      return 'bg-red-100 text-red-800'
    case 'cancelled':
      return 'bg-gray-100 text-gray-600'
    default:
      return 'bg-gray-100 text-gray-700'
  }
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function CheckDot({ ok }: { ok: boolean }) {
  return (
    <span
      className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
        ok ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-400'
      }`}
      aria-hidden
    >
      {ok ? '✓' : ''}
    </span>
  )
}

export default function EmailCampaignDetailClient({
  campaignId,
}: {
  campaignId: string
  embedded?: boolean
}) {
  const router = useRouter()
  const [campaign, setCampaign] = useState<Campaign | null>(null)
  const [templates, setTemplates] = useState<TemplateOption[]>([])
  const [segments, setSegments] = useState<SegmentOption[]>([])
  const [htmlPreview, setHtmlPreview] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [saving, setSaving] = useState(false)
  const [copying, setCopying] = useState(false)
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [fromName, setFromName] = useState('Sophie at FIBI')
  const [fromEmail, setFromEmail] = useState('hello@fibi.world')
  const [replyTo, setReplyTo] = useState('')
  const [subject, setSubject] = useState('')
  const [previewText, setPreviewText] = useState('')
  const [templateSlug, setTemplateSlug] = useState('')
  const [htmlContent, setHtmlContent] = useState('')
  const [modules, setModules] = useState<EmailModule[]>([createModule('text')])
  const [testTo, setTestTo] = useState('')
  const [sendingTest, setSendingTest] = useState(false)
  const [segmentId, setSegmentId] = useState('')
  const [conditions, setConditions] = useState<ConditionsForm>({})
  const [scheduleMode, setScheduleMode] = useState<'draft' | 'later'>('draft')
  const [scheduledAt, setScheduledAt] = useState('')
  const [topLinks, setTopLinks] = useState<{ url: string; clicks: number }[]>([])
  const [recentRecipients, setRecentRecipients] = useState<
    { email: string; userId: string | null; status: string }[]
  >([])
  const [openPanel, setOpenPanel] = useState<SetupPanel>('details')
  const [view, setView] = useState<ViewMode>('edit')
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [recipientCount, setRecipientCount] = useState<number | null>(null)
  const [audience, setAudience] = useState<CampaignAudience>('accounts')
  const [audienceError, setAudienceError] = useState<string | null>(null)
  const [footerAddress, setFooterAddress] = useState('')

  const getAuthHeaders = useCallback(async () => getAdminAuthHeaders(), [])

  const applyCampaignToForm = (c: Campaign) => {
    setName(c.name || '')
    setFromName(c.from_name || 'Sophie at FIBI')
    setFromEmail(c.from_email || 'hello@fibi.world')
    setReplyTo(c.reply_to || '')
    setSubject(c.subject || '')
    setPreviewText(c.preview_text || '')
    setTemplateSlug(c.template_slug || '')
    setSegmentId(c.segment_id || '')
    setConditions(conditionsToForm(c.filters ?? {}))
    setAudience(audienceFromFilters(c.filters))
    if (c.status === 'scheduled' && c.scheduled_at) {
      setScheduleMode('later')
      setScheduledAt(toDatetimeLocalValue(c.scheduled_at))
    } else {
      setScheduleMode('draft')
      setScheduledAt('')
    }
    if (c.status === 'sent' || c.status === 'sending') setView('report')
  }

  const refreshWrappedPreview = (body: string, preview: string | null, footer = footerAddress) => {
    const withPre =
      preview?.trim()
        ? `<div style="display:none;font-size:1px;color:#fff;max-height:0;overflow:hidden;">${preview.replace(/</g, '')}</div>${body}`
        : body
    setHtmlPreview(wrapEmailWithLayout(withPre || '', footer ? { footerAddress: footer } : undefined))
  }

  const loadPreview = async (
    headers: Record<string, string>,
    slug: string,
    preview: string | null,
    campaignHtml?: string | null,
    campaignModules?: EmailModule[] | null,
    footer?: string
  ) => {
    let body =
      typeof campaignHtml === 'string' && campaignHtml.trim() ? campaignHtml : ''
    let nextModules: EmailModule[] | null = isEmailModules(campaignModules)
      ? campaignModules
      : null
    if ((!body || !nextModules) && slug) {
      const tRes = await fetch(`/api/admin/emails/templates/${encodeURIComponent(slug)}`, {
        credentials: 'include',
        headers,
      })
      if (tRes.ok) {
        const t = await tRes.json()
        if (!body) body = typeof t.html_content === 'string' ? t.html_content : ''
        if (!nextModules && isEmailModules(t.modules_json)) nextModules = t.modules_json
      }
    }
    setHtmlContent(body)
    setModules(nextModules ?? htmlToModules(body))
    refreshWrappedPreview(body, preview, footer)
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const headers = await getAuthHeaders()
      const [cRes, tRes, sRes] = await Promise.all([
        fetch(`/api/admin/emails/campaigns/${campaignId}`, { credentials: 'include', headers }),
        fetch('/api/admin/emails/templates', { credentials: 'include', headers }),
        fetch('/api/admin/emails/segments', { credentials: 'include', headers }),
      ])
      if (!cRes.ok) {
        setError(cRes.status === 404 ? 'Email not found' : 'Could not load email')
        return
      }
      const data = await cRes.json()
      const c = data.campaign as Campaign
      setCampaign(c)
      const footer = typeof data.footer_address === 'string' ? data.footer_address : ''
      setFooterAddress(footer)
      applyCampaignToForm(c)
      if (['draft', 'scheduled', 'failed'].includes(c.status)) {
        void previewAudience(audienceFromFilters(c.filters), {
          segmentId: c.segment_id || '',
          conditions: conditionsToForm(c.filters ?? {}),
        }).catch(() => undefined)
      }

      if (tRes.ok) {
        const tData = await tRes.json()
        setTemplates(
          (tData.templates ?? []).map((t: { slug: string; name: string; subject?: string }) => ({
            slug: t.slug,
            name: t.name,
            subject: t.subject ?? '',
          }))
        )
      }
      if (sRes.ok) {
        const sData = await sRes.json()
        setSegments(
          (sData.segments ?? []).map((s: { id: string; name: string }) => ({
            id: s.id,
            name: s.name,
          }))
        )
      }

      await loadPreview(
        headers,
        c.template_slug,
        c.preview_text,
        c.html_content,
        c.modules_json,
        footer
      )

      const rRes = await fetch(`/api/admin/emails/campaigns/${campaignId}/report`, {
        credentials: 'include',
        headers,
      })
      if (rRes.ok) {
        const rData = await rRes.json()
        setTopLinks(rData.topLinks ?? [])
        setRecentRecipients(
          (rData.recentRecipients ?? []).map(
            (r: {
              email: string
              userId: string | null
              status: string
              openedAt?: string | null
              bouncedAt?: string | null
              complainedAt?: string | null
            }) => ({
              email: r.email,
              userId: r.userId,
              status: r.complainedAt ? 'Marked as spam' : r.bouncedAt ? 'bounced' : r.openedAt ? 'opened' : r.status,
            })
          )
        )
      }
    } catch {
      setError('Could not load email')
    } finally {
      setLoading(false)
    }
  }, [campaignId, getAuthHeaders])

  useEffect(() => {
    load()
  }, [load])

  const canEdit = campaign ? ['draft', 'scheduled', 'failed'].includes(campaign.status) : false
  const stuck = campaign ? isStuckSending(campaign) : false
  const partlySent = campaign ? isPartlySent(campaign) : false
  const canSend = campaign ? ['draft', 'scheduled', 'failed'].includes(campaign.status) || stuck : false
  const hasFooter = checkFooterAddress(footerAddress).ok
  const canCancel = campaign ? ['draft', 'scheduled'].includes(campaign.status) : false

  const checklist = useMemo(() => {
    const hasAudience = !!segmentId || Object.keys(formToConditions(conditions)).length >= 0
    return {
      details: !!name.trim(),
      recipients: hasAudience,
      send: !!fromName.trim() && fromEmail.includes('@') && !!subject.trim(),
      content: !!htmlContent.trim() && !!templateSlug,
      schedule: scheduleMode === 'draft' || !!scheduledAt,
    }
  }, [name, segmentId, conditions, fromName, fromEmail, subject, htmlContent, templateSlug, scheduleMode, scheduledAt])

  const allReady =
    checklist.details && checklist.send && checklist.content && checklist.schedule && hasFooter

  const currentSegmentId = segmentId
  const currentConditions = conditions
  const previewAudience = async (
    nextAudience: CampaignAudience = audience,
    saved?: { segmentId: string; conditions: typeof conditions }
  ) => {
    const segmentId = saved ? saved.segmentId : currentSegmentId
    const conditions = saved ? saved.conditions : currentConditions
    setAudienceError(null)
    const headers = await getAuthHeaders()
    let qs = ''
    if (segmentId) {
      const segRes = await fetch(`/api/admin/emails/segments/${segmentId}`, {
        credentials: 'include',
        headers,
      })
      if (segRes.ok) {
        const segData = await segRes.json()
        const c = (segData.segment?.conditions ?? {}) as Record<string, unknown>
        const params = new URLSearchParams()
        if (typeof c.confirmed === 'boolean') params.set('confirmed', c.confirmed ? '1' : '0')
        if (typeof c.places_count_gt === 'number') params.set('places_count_gt', String(c.places_count_gt))
        if (typeof c.places_count_lt === 'number') params.set('places_count_lt', String(c.places_count_lt))
        if (typeof c.itineraries_count_gt === 'number')
          params.set('itineraries_count_gt', String(c.itineraries_count_gt))
        if (typeof c.last_login_days_gt === 'number')
          params.set('last_login_days_gt', String(c.last_login_days_gt))
        if (typeof c.created_days_gt === 'number') params.set('created_days_gt', String(c.created_days_gt))
        if (typeof c.created_days_lt === 'number') params.set('created_days_lt', String(c.created_days_lt))
        qs = params.toString()
      }
    } else {
      const f = formToConditions(conditions)
      const params = new URLSearchParams()
      if (typeof f.confirmed === 'boolean') params.set('confirmed', f.confirmed ? '1' : '0')
      if (typeof f.places_count_gt === 'number') params.set('places_count_gt', String(f.places_count_gt))
      if (typeof f.places_count_lt === 'number') params.set('places_count_lt', String(f.places_count_lt))
      if (typeof f.itineraries_count_gt === 'number')
        params.set('itineraries_count_gt', String(f.itineraries_count_gt))
      if (typeof f.last_login_days_gt === 'number')
        params.set('last_login_days_gt', String(f.last_login_days_gt))
      if (typeof f.created_days_gt === 'number') params.set('created_days_gt', String(f.created_days_gt))
      if (typeof f.created_days_lt === 'number') params.set('created_days_lt', String(f.created_days_lt))
      qs = params.toString()
    }
    const query = new URLSearchParams(qs)
    query.set('audience', nextAudience)
    const res = await fetch(`/api/admin/emails/recipients?${query}`, {
      credentials: 'include',
      headers,
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      setRecipientCount(data.count ?? 0)
    } else {
      setRecipientCount(null)
      setAudienceError(data.error || 'Could not count recipients')
    }
  }

  const saveAll = async (opts?: { silent?: boolean }): Promise<boolean> => {
    if (!campaign || !canEdit) return false
    setSaving(true)
    setSaveError(null)
    if (!opts?.silent) setActionMessage(null)
    try {
      if (!name.trim()) {
        setSaveError('Add an email name')
        setOpenPanel('details')
        return false
      }
      if (!subject.trim()) {
        setSaveError('Add a subject line')
        setOpenPanel('send')
        return false
      }
      if (!templateSlug) {
        setSaveError('Choose a starting template')
        return false
      }
      if (!fromName.trim() || !fromEmail.includes('@')) {
        setSaveError('Check from name and email')
        setOpenPanel('send')
        return false
      }
      if (scheduleMode === 'later' && !scheduledAt) {
        setSaveError('Pick a send time, or keep as draft')
        setOpenPanel('schedule')
        return false
      }

      const headers = await getAuthHeaders()
      const body: Record<string, unknown> = {
        name: name.trim(),
        subject: subject.trim(),
        preview_text: previewText.trim() || null,
        from_name: fromName.trim(),
        from_email: fromEmail.trim(),
        reply_to: replyTo.trim() || null,
        template_slug: templateSlug,
        segment_id: segmentId || null,
        filters: { ...(segmentId ? {} : formToConditions(conditions)), audience },
        html_content: htmlContent,
        modules_json: modules,
      }

      if (scheduleMode === 'later') {
        body.status = 'scheduled'
        body.scheduled_at = new Date(scheduledAt).toISOString()
      } else {
        body.status = 'draft'
        body.scheduled_at = null
      }

      const res = await fetch(`/api/admin/emails/campaigns/${campaign.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSaveError(data.error || 'Could not save')
        return false
      }
      if (!opts?.silent) setActionMessage('Saved.')
      await load()
      return true
    } catch {
      setSaveError("That didn't work. Try again.")
      return false
    } finally {
      setSaving(false)
    }
  }

  const sendNow = async () => {
    if (!campaign || !hasFooter) return
    const prompt = partlySent || stuck ? 'Resume sending to the people still waiting?' : 'Send this email now?'
    if (!confirm(prompt)) return
    setSending(true)
    setActionMessage(null)
    try {
      if (canEdit) {
        const ok = await saveAll({ silent: true })
        if (!ok) return
      }
      const headers = await getAuthHeaders()
      const res = await fetch(`/api/admin/emails/campaigns/${campaign.id}/send`, {
        method: 'POST',
        credentials: 'include',
        headers,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const detail =
          Array.isArray(data.errors) && data.errors.length
            ? data.errors.join(' · ')
            : data.error || 'Send failed'
        setActionMessage(detail)
        await load()
        return
      }
      setActionMessage(
        data.limitReached
          ? `Sent ${data.sent ?? 0} this time. The rest will follow on the next daily run, or you can resume now.`
          : `Sent ${data.sent ?? 0}, skipped ${data.skipped ?? 0}, failed ${data.failed ?? 0}`
      )
      await load()
      setView(data.limitReached ? 'edit' : 'report')
    } finally {
      setSending(false)
    }
  }

  const cancelCampaign = async () => {
    if (!campaign || !confirm('Cancel this email?')) return
    const headers = await getAuthHeaders()
    await fetch(`/api/admin/emails/campaigns/${campaign.id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'cancelled' }),
    })
    await load()
  }

  const copyCampaign = async () => {
    if (!campaign) return
    setCopying(true)
    try {
      const headers = await getAuthHeaders()
      const res = await fetch(`/api/admin/emails/campaigns/${campaign.id}/copy`, {
        method: 'POST',
        credentials: 'include',
        headers,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSaveError(data.error || 'Could not copy')
        return
      }
      const newId = data.campaign?.id as string | undefined
      if (newId) router.push(`/app/admin/emails/campaigns/${newId}`)
    } finally {
      setCopying(false)
    }
  }

  const sendTest = async () => {
    if (!campaign) return
    const to = testTo.trim()
    if (!to.includes('@')) {
      setSaveError('Enter a valid test email address')
      return
    }
    setSendingTest(true)
    setSaveError(null)
    setActionMessage(null)
    try {
      const headers = await getAuthHeaders()
      if (canEdit && htmlContent) {
        await fetch(`/api/admin/emails/campaigns/${campaign.id}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            template_slug: templateSlug,
            html_content: htmlContent,
            modules_json: modules,
            subject: subject.trim() || null,
            reply_to: replyTo.trim() || null,
            from_name: fromName.trim(),
            from_email: fromEmail.trim(),
            preview_text: previewText.trim() || null,
          }),
        })
      }
      const res = await fetch(`/api/admin/emails/campaigns/${campaign.id}/send-test`, {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ to }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSaveError(data.error || 'Could not send test')
        return
      }
      setActionMessage(data.message || `Test sent to ${to}`)
    } catch {
      setSaveError("That didn't work. Try again.")
    } finally {
      setSendingTest(false)
    }
  }

  if (loading) {
    return <div className="text-sm text-gray-500">Loading email…</div>
  }

  if (error || !campaign) {
    return (
      <div>
        <p className="text-sm text-red-600" role="alert">
          {error || 'Not found'}
        </p>
        <Link href="/app/admin/emails/campaigns" className="mt-2 inline-block text-sm underline">
          ← Back to emails
        </Link>
      </div>
    )
  }

  const sanitized = DOMPurify.sanitize(htmlPreview, {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'em', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'div', 'span', 'img',
      'table', 'tr', 'td', 'tbody', 'thead', 'th', 'body', 'html', 'head', 'meta', 'hr',
    ],
    ALLOWED_ATTR: [
      'href', 'target', 'rel', 'src', 'alt', 'style', 'width', 'height', 'cellpadding',
      'cellspacing', 'border', 'align', 'role',
    ],
  })

  const togglePanel = (panel: SetupPanel) => {
    setOpenPanel((current) => (current === panel ? null : panel))
  }

  const audienceLabel = CAMPAIGN_AUDIENCE_LABELS[audience]
  const segmentLabel =
    segmentId && audience !== 'mailing_list'
      ? `${audienceLabel} · ${segments.find((s) => s.id === segmentId)?.name || 'Segment'}`
      : audience !== 'mailing_list' && Object.keys(formToConditions(conditions)).length > 0
        ? `${audienceLabel} · Filtered`
        : audienceLabel

  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col">
      {/* HubSpot-style top action bar */}
      <div className="sticky top-0 z-20 -mx-1 mb-3 rounded-2xl border border-gray-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/app/admin/emails/campaigns"
            className="text-sm text-gray-500 hover:text-gray-900"
          >
            ← Emails
          </Link>
          <div className="min-w-0 flex-1">
            {canEdit ? (
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full max-w-md border-0 bg-transparent text-lg font-semibold text-gray-900 outline-none ring-0 placeholder:text-gray-400 focus:ring-0"
                placeholder="Untitled email"
              />
            ) : (
              <h1 className="truncate text-lg font-semibold text-gray-900">{campaign.name}</h1>
            )}
          </div>
          <span
            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${statusBadgeClass(campaign.status)}`}
          >
            {campaign.status}
          </span>
          <div className="flex flex-wrap gap-2">
            {(campaign.status === 'sent' || campaign.status === 'sending') && (
              <button
                type="button"
                onClick={() => setView(view === 'report' ? 'edit' : 'report')}
                className="rounded-full border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50"
              >
                {view === 'report' ? 'View email' : 'Report'}
              </button>
            )}
            <button
              type="button"
              onClick={copyCampaign}
              disabled={copying}
              className="rounded-full border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              {copying ? 'Copying…' : 'Copy'}
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => void saveAll()}
                disabled={saving}
                className="rounded-full border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={() => setView(view === 'review' ? 'edit' : 'review')}
                className="rounded-full border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50"
              >
                {view === 'review' ? 'Back to edit' : 'Review'}
              </button>
            )}
            {canSend && (
              <button
                type="button"
                onClick={() => {
                  if (view !== 'review') setView('review')
                  else void sendNow()
                }}
                disabled={sending || (view === 'review' && !allReady)}
                className="rounded-full bg-[#2E9EE8] px-4 py-1.5 text-sm font-medium text-white hover:bg-[#1B80C7] disabled:opacity-50"
              >
                {sending
                  ? 'Sending…'
                  : view === 'review'
                    ? partlySent || stuck
                      ? 'Resume sending'
                      : 'Send now'
                    : partlySent || stuck
                      ? 'Review and resume'
                      : 'Review and send'}
              </button>
            )}
          </div>
        </div>
        {(partlySent || stuck) && (
          <p className="mt-2 text-sm text-amber-800" role="status">
            Partly sent: {campaign.sent_count} of {campaign.audience_count}
            {campaign.status === 'scheduled' ? '. The rest will go out on the next daily run.' : ''}
          </p>
        )}
        {(actionMessage || saveError) && (
          <p
            className={`mt-2 text-sm ${saveError ? 'text-red-600' : 'text-emerald-700'}`}
            role={saveError ? 'alert' : 'status'}
          >
            {saveError || actionMessage}
          </p>
        )}
      </div>

      {view === 'report' ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-semibold text-gray-900">Performance</h2>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Sent', String(campaign.sent_count)],
              ['Open rate', pct(campaign.opened_count, campaign.sent_count)],
              ['Click rate', pct(campaign.clicked_count, campaign.sent_count)],
              ['Bounce', pct(campaign.bounced_count, campaign.sent_count)],
              ['Spam complaints', pct(campaign.complained_count ?? 0, campaign.sent_count)],
              ['Unsub', pct(campaign.unsubscribed_count, campaign.sent_count)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                <p className="text-xs text-gray-500">{label}</p>
                <p className="text-xl font-semibold text-gray-900">{value}</p>
              </div>
            ))}
          </div>
          {topLinks.length > 0 && (
            <div className="mb-6">
              <h3 className="mb-2 text-sm font-semibold text-gray-900">Top links</h3>
              <ul className="space-y-2 text-sm">
                {topLinks.map((l) => (
                  <li key={l.url} className="flex justify-between gap-4">
                    <a href={l.url} target="_blank" rel="noreferrer" className="truncate text-[#1B80C7] underline">
                      {l.url}
                    </a>
                    <span className="shrink-0 text-gray-500">{l.clicks}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {recentRecipients.length > 0 && (
            <div className="mb-4 overflow-hidden rounded-xl border border-gray-100">
              <div className="border-b border-gray-100 px-4 py-2 text-sm font-semibold">Recent recipients</div>
              <ul className="max-h-56 divide-y divide-gray-50 overflow-y-auto text-sm">
                {recentRecipients.map((r, i) => (
                  <li key={`${r.email}-${i}`} className="flex justify-between gap-3 px-4 py-2">
                    {r.userId ? (
                      <Link href={`/app/admin/people/${r.userId}`} className="truncate underline">
                        {r.email}
                      </Link>
                    ) : (
                      <span className="truncate">{r.email}</span>
                    )}
                    <span className="shrink-0 capitalize text-gray-500">{r.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Link
            href={`/app/admin/emails/activity?campaign_id=${encodeURIComponent(campaign.id)}`}
            className="text-sm underline text-gray-700"
          >
            Open activity for this email
          </Link>
        </div>
      ) : view === 'review' ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
          <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-gray-900">Review before you send</h2>
            <p className="text-sm text-gray-600">
              Check each item, then send. Audience is always limited to people who opted in.
            </p>
            {!hasFooter && <FooterAddressWarning className="" />}
            <ul className="space-y-2 text-sm">
              {[
                { ok: checklist.details, label: `Name: ${name || '—'}` },
                { ok: checklist.recipients, label: `Audience: ${segmentLabel}${recipientCount != null ? ` · ${recipientCount} people` : ''}` },
                { ok: checklist.send, label: `From ${fromName} <${fromEmail}> · Subject: ${subject || '—'}` },
                { ok: checklist.content, label: htmlContent ? 'Content ready' : 'Content missing' },
                {
                  ok: checklist.schedule,
                  label:
                    scheduleMode === 'later' && scheduledAt
                      ? `Scheduled ${new Date(scheduledAt).toLocaleString()}`
                      : 'Send immediately when you click Send now',
                },
              ].map((item) => (
                <li key={item.label} className="flex items-start gap-2 rounded-xl border border-gray-100 px-3 py-2.5">
                  <CheckDot ok={item.ok} />
                  <span className={item.ok ? 'text-gray-800' : 'text-gray-500'}>{item.label}</span>
                </li>
              ))}
            </ul>
            {canCancel && (
              <button
                type="button"
                onClick={cancelCampaign}
                className="text-sm text-red-600 underline"
              >
                Cancel this email
              </button>
            )}
          </div>
          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm lg:sticky lg:top-24 self-start">
            <div className="border-b border-gray-100 bg-gray-50 px-4 py-3 text-sm text-gray-600">
              Preview
            </div>
            <div className="border-b border-gray-50 px-4 py-3 text-sm">
              <p className="font-medium text-gray-900">{fromName}</p>
              <p className="font-semibold text-gray-800">{subject || 'No subject'}</p>
              <p className="text-gray-500">{previewText || 'No preview text'}</p>
            </div>
            {htmlPreview ? (
              <div
                className="max-h-[60vh] overflow-y-auto bg-[#FAFAFA] p-3"
                dangerouslySetInnerHTML={{ __html: sanitized }}
              />
            ) : (
              <p className="p-6 text-sm text-gray-500">Nothing to preview yet.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[280px_minmax(0,1fr)_minmax(300px,380px)]">
          {/* Left setup rail */}
          <aside className="space-y-2 self-start lg:sticky lg:top-24">
            <p className="px-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
              Setup
            </p>

            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => togglePanel('details')}
                className="flex w-full items-start gap-2 px-3 py-3 text-left hover:bg-gray-50"
              >
                <CheckDot ok={checklist.details} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-gray-900">Details</span>
                  <span className="block truncate text-xs text-gray-500">{name || 'Name this email'}</span>
                </span>
              </button>
              {openPanel === 'details' && (
                <div className="space-y-3 border-t border-gray-100 px-3 py-3 text-sm">
                  <label className="block">
                    <span className="text-xs text-gray-500">Internal name</span>
                    <input
                      type="text"
                      value={name}
                      disabled={!canEdit}
                      onChange={(e) => setName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 disabled:bg-gray-50"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-gray-500">Start from template</span>
                    <select
                      value={templateSlug}
                      disabled={!canEdit}
                      onChange={async (e) => {
                        const slug = e.target.value
                        setTemplateSlug(slug)
                        const t = templates.find((x) => x.slug === slug)
                        if (t?.subject && !subject.trim()) setSubject(t.subject)
                        const headers = await getAuthHeaders()
                        await loadPreview(headers, slug, previewText, null, null)
                      }}
                      className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 disabled:bg-gray-50"
                    >
                      <option value="">Select…</option>
                      {templates.map((t) => (
                        <option key={t.slug} value={t.slug}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => togglePanel('recipients')}
                className="flex w-full items-start gap-2 px-3 py-3 text-left hover:bg-gray-50"
              >
                <CheckDot ok={checklist.recipients} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-gray-900">Recipients</span>
                  <span className="block truncate text-xs text-gray-500">{segmentLabel}</span>
                  {recipientCount != null && (
                    <span className="block text-xs text-gray-500">
                      {recipientCount} {recipientCount === 1 ? 'recipient' : 'recipients'}
                    </span>
                  )}
                </span>
              </button>
              {openPanel === 'recipients' && (
                <div className="space-y-3 border-t border-gray-100 px-3 py-3 text-sm">
                  <label className="block">
                    <span className="text-xs text-gray-500">Audience</span>
                    <select
                      value={audience}
                      disabled={!canEdit}
                      onChange={(e) => {
                        const next = parseCampaignAudience(e.target.value)
                        setAudience(next)
                        setRecipientCount(null)
                        void previewAudience(next)
                      }}
                      className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 disabled:bg-gray-50"
                    >
                      {(Object.keys(CAMPAIGN_AUDIENCE_LABELS) as CampaignAudience[]).map((key) => (
                        <option key={key} value={key}>
                          {CAMPAIGN_AUDIENCE_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {audience === 'both' && (
                    <p className="text-xs text-gray-500">
                      Segments and filters apply to accounts. Each address gets one email.
                    </p>
                  )}
                  <label className={audience === 'mailing_list' ? 'hidden' : 'block'}>
                    <span className="text-xs text-gray-500">Segment</span>
                    <select
                      value={segmentId}
                      disabled={!canEdit}
                      onChange={(e) => {
                        setSegmentId(e.target.value)
                        setRecipientCount(null)
                      }}
                      className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 disabled:bg-gray-50"
                    >
                      <option value="">All opted-in / custom</option>
                      {segments.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!segmentId && audience !== 'mailing_list' && (
                    <AudienceConditionsForm
                      value={conditions}
                      onChange={(c) => {
                        setConditions(c)
                        setRecipientCount(null)
                      }}
                      disabled={!canEdit}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => void previewAudience()}
                    className="text-xs underline text-gray-600"
                  >
                    Preview count
                  </button>
                  {recipientCount != null && (
                    <p className="text-xs text-gray-600">{recipientCount} recipients</p>
                  )}
                  {audienceError && (
                    <p className="text-xs text-red-600" role="alert">
                      {audienceError}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => togglePanel('send')}
                className="flex w-full items-start gap-2 px-3 py-3 text-left hover:bg-gray-50"
              >
                <CheckDot ok={checklist.send} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-gray-900">Send info</span>
                  <span className="block truncate text-xs text-gray-500">
                    {subject || 'Subject & from'}
                  </span>
                </span>
              </button>
              {openPanel === 'send' && (
                <div className="space-y-3 border-t border-gray-100 px-3 py-3 text-sm">
                  <label className="block">
                    <span className="text-xs text-gray-500">From name</span>
                    <input
                      type="text"
                      value={fromName}
                      disabled={!canEdit}
                      onChange={(e) => setFromName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 disabled:bg-gray-50"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-gray-500">From email</span>
                    <input
                      type="email"
                      value={fromEmail}
                      disabled={!canEdit}
                      onChange={(e) => setFromEmail(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 disabled:bg-gray-50"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-gray-500">Reply-to</span>
                    <input
                      type="email"
                      value={replyTo}
                      disabled={!canEdit}
                      onChange={(e) => setReplyTo(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 disabled:bg-gray-50"
                      placeholder="Optional"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-gray-500">Subject</span>
                    <input
                      type="text"
                      value={subject}
                      disabled={!canEdit}
                      onChange={(e) => setSubject(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 disabled:bg-gray-50"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-gray-500">Preview text</span>
                    <input
                      type="text"
                      value={previewText}
                      disabled={!canEdit}
                      onChange={(e) => {
                        setPreviewText(e.target.value)
                        refreshWrappedPreview(htmlContent, e.target.value)
                      }}
                      className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 disabled:bg-gray-50"
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => togglePanel('schedule')}
                className="flex w-full items-start gap-2 px-3 py-3 text-left hover:bg-gray-50"
              >
                <CheckDot ok={checklist.schedule} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-gray-900">Schedule</span>
                  <span className="block truncate text-xs text-gray-500">
                    {scheduleMode === 'later' && scheduledAt
                      ? new Date(scheduledAt).toLocaleString()
                      : 'Draft / send now'}
                  </span>
                </span>
              </button>
              {openPanel === 'schedule' && canEdit && (
                <div className="space-y-3 border-t border-gray-100 px-3 py-3 text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      checked={scheduleMode === 'draft'}
                      onChange={() => setScheduleMode('draft')}
                    />
                    Keep as draft
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      checked={scheduleMode === 'later'}
                      onChange={() => setScheduleMode('later')}
                    />
                    Schedule for later
                  </label>
                  {scheduleMode === 'later' && (
                    <input
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      className="w-full rounded-lg border border-gray-200 px-2.5 py-1.5"
                    />
                  )}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-3 text-sm">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                Send a test
              </p>
              <div className="flex flex-col gap-2">
                <input
                  type="email"
                  value={testTo}
                  onChange={(e) => setTestTo(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-gray-200 px-2.5 py-1.5"
                />
                <button
                  type="button"
                  onClick={sendTest}
                  disabled={sendingTest || !htmlContent}
                  className="rounded-full border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
                >
                  {sendingTest ? 'Sending…' : 'Send test'}
                </button>
              </div>
            </div>
          </aside>

          {/* Center: content builder */}
          <section className="min-w-0 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">Content</h2>
                <p className="text-xs text-gray-500">
                  Drag modules to build the email. Saves with this email only.
                </p>
              </div>
            </div>
            {!templateSlug && !htmlContent ? (
              <p className="py-16 text-center text-sm text-gray-500">
                Choose a template in Details to start building.
              </p>
            ) : (
              <EmailModuleBuilder
                key={`${templateSlug}-${campaign.id}`}
                modules={modules}
                onChange={(next, html) => {
                  setModules(next)
                  setHtmlContent(html)
                  refreshWrappedPreview(html, previewText)
                }}
                disabled={!canEdit}
                showLivePreview={false}
              />
            )}
          </section>

          {/* Right sticky preview */}
          <aside className="self-start overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm lg:sticky lg:top-24">
            <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-3 py-2">
              <p className="text-xs font-medium text-gray-600">Preview</p>
              <div className="flex gap-1">
                {(['desktop', 'mobile'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPreviewDevice(mode)}
                    className={`rounded-full px-2.5 py-1 text-xs capitalize ${
                      previewDevice === mode
                        ? 'bg-white font-medium text-gray-900 shadow-sm'
                        : 'text-gray-500'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
            <div className="border-b border-gray-50 px-4 py-3 text-sm">
              <p className="text-xs text-gray-400">Inbox</p>
              <p className="font-medium text-gray-900">{fromName || 'FIBI'}</p>
              <p className="font-semibold text-gray-800">{subject || 'No subject'}</p>
              <p className="text-gray-500">{previewText || 'Preview text appears here'}</p>
            </div>
            <div
              className={`mx-auto max-h-[65vh] overflow-y-auto bg-[#FAFAFA] p-3 ${
                previewDevice === 'mobile' ? 'max-w-[340px]' : 'w-full'
              }`}
            >
              {htmlPreview ? (
                <div dangerouslySetInnerHTML={{ __html: sanitized }} />
              ) : (
                <p className="py-10 text-center text-sm text-gray-500">Nothing to preview yet.</p>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
