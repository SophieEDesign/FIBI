'use client'

import { useEffect, useState, useCallback } from 'react'
import AudienceConditionsForm from '@/components/admin/AudienceConditionsForm'
import EmailModuleBuilder from '@/components/admin/EmailModuleBuilder'
import { type ConditionsForm, formToConditions } from '@/lib/email-conditions'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'
import {
  createModule,
  htmlToModules,
  isEmailModules,
  type EmailModule,
} from '@/lib/email-modules'

interface Template {
  id: string
  name: string
  slug: string
  subject: string
  html_content?: string
  modules_json?: EmailModule[] | null
  is_active: boolean
  opened_30d?: number
  created_at?: string
  updated_at?: string
}

interface SegmentOption {
  id: string
  name: string
  conditions: Record<string, unknown>
}

export default function EmailTemplatesClient({ embedded = false }: { embedded?: boolean }) {
  const [templates, setTemplates] = useState<Template[]>([])
  const [segments, setSegments] = useState<SegmentOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Template | null>(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ name: '', slug: '', subject: '', html_content: '', is_active: false })
  const [modules, setModules] = useState<EmailModule[]>([createModule('text')])
  const [testEmail, setTestEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [sendingTest, setSendingTest] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [oneOffConditions, setOneOffConditions] = useState<ConditionsForm>({})
  const [selectedSegmentId, setSelectedSegmentId] = useState('')
  const [recipientCount, setRecipientCount] = useState<number | null>(null)
  const [loadingRecipients, setLoadingRecipients] = useState(false)
  const [sendingOneOff, setSendingOneOff] = useState(false)
  const [oneOffResult, setOneOffResult] = useState<{ sent: number; skipped: number; skippedRecent: number; failed: number; errors: string[] } | null>(null)
  const [showOneOff, setShowOneOff] = useState(false)


  const fetchTemplates = useCallback(async () => {
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/emails/templates', { credentials: 'include', headers })
      if (!res.ok) {
        setError(res.status === 403 ? 'Access denied' : 'Failed to load templates')
        return
      }
      const data = await res.json()
      setTemplates(data.templates ?? [])
    } catch {
      setError('Failed to load templates')
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchSegments = useCallback(async () => {
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/emails/segments', { credentials: 'include', headers })
      if (!res.ok) return
      const data = await res.json()
      setSegments(data.segments ?? [])
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    fetchTemplates()
    fetchSegments()
  }, [fetchTemplates, fetchSegments])

  const slugify = (s: string) =>
    s.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-_]/g, '')

  const handleCreate = () => {
    setCreating(true)
    setEditing(null)
    setForm({ name: '', slug: '', subject: '', html_content: '', is_active: false })
    setModules([createModule('heading'), createModule('text'), createModule('button')])
    setFormError(null)
    setRecipientCount(null)
    setOneOffResult(null)
  }

  const resolveFilters = useCallback((): Record<string, unknown> | undefined => {
    if (selectedSegmentId) {
      const seg = segments.find((s) => s.id === selectedSegmentId)
      if (seg?.conditions && Object.keys(seg.conditions).length) return seg.conditions
      return undefined
    }
    const f = formToConditions(oneOffConditions)
    return Object.keys(f).length ? f : undefined
  }, [selectedSegmentId, segments, oneOffConditions])

  const buildRecipientsQuery = useCallback(() => {
    const filters = resolveFilters() ?? {}
    const params = new URLSearchParams()
    if (filters.confirmed === true) params.set('confirmed', '1')
    if (typeof filters.places_count_gt === 'number') params.set('places_count_gt', String(filters.places_count_gt))
    if (typeof filters.places_count_lt === 'number') params.set('places_count_lt', String(filters.places_count_lt))
    if (typeof filters.itineraries_count_gt === 'number')
      params.set('itineraries_count_gt', String(filters.itineraries_count_gt))
    if (typeof filters.last_login_days_gt === 'number')
      params.set('last_login_days_gt', String(filters.last_login_days_gt))
    if (typeof filters.created_days_gt === 'number') params.set('created_days_gt', String(filters.created_days_gt))
    if (typeof filters.created_days_lt === 'number') params.set('created_days_lt', String(filters.created_days_lt))
    if (filters.founding_followup_sent === true) params.set('founding_followup_sent', '1')
    if (filters.founding_followup_sent === false) params.set('founding_followup_sent', '0')
    return params.toString()
  }, [resolveFilters])

  const handlePreviewRecipients = useCallback(async () => {
    if (!editing?.slug) return
    setLoadingRecipients(true)
    setRecipientCount(null)
    setOneOffResult(null)
    try {
      const headers = await getAdminAuthHeaders()
      const qs = buildRecipientsQuery()
      const res = await fetch(`/api/admin/emails/recipients${qs ? `?${qs}` : ''}`, { credentials: 'include', headers })
      if (!res.ok) {
        setFormError('Failed to load recipient count')
        return
      }
      const data = await res.json()
      setRecipientCount(data.count ?? 0)
    } catch {
      setFormError('Failed to load recipient count')
    } finally {
      setLoadingRecipients(false)
    }
  }, [editing?.slug,  buildRecipientsQuery])

  const handleSendOneOff = useCallback(async () => {
    const slug = editing?.slug
    if (!slug) return
    const count = recipientCount ?? 0
    if (count <= 0 && !window.confirm('No filters selected — this will send to all marketing-opted-in users. Continue?')) return
    if (count > 0 && !window.confirm(`Send this template to ${count} recipient(s)?`)) return
    setSendingOneOff(true)
    setOneOffResult(null)
    setFormError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/emails/send-one-off', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          template_slug: slug,
          filters: resolveFilters(),
          segment_id: selectedSegmentId || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFormError(data.error ?? 'Failed to send')
        return
      }
      setOneOffResult({
        sent: data.sent ?? 0,
        skipped: data.skipped ?? 0,
        skippedRecent: data.skippedRecent ?? 0,
        failed: data.failed ?? 0,
        errors: Array.isArray(data.errors) ? data.errors : [],
      })
      setRecipientCount(null)
    } catch {
      setFormError('Failed to send one-off')
    } finally {
      setSendingOneOff(false)
    }
  }, [editing?.slug, recipientCount,  resolveFilters, selectedSegmentId])

  const handleEdit = async (t: Template) => {
    setEditing(t)
    setCreating(false)
    setFormError(null)
    setRecipientCount(null)
    setOneOffResult(null)
    setOneOffConditions({})
    setSelectedSegmentId('')
    setForm({
      name: t.name,
      slug: t.slug,
      subject: t.subject,
      html_content: t.html_content ?? '',
      is_active: t.is_active,
    })
    setModules(
      isEmailModules(t.modules_json) ? t.modules_json : htmlToModules(t.html_content)
    )
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/emails/templates/${encodeURIComponent(t.slug)}`, {
        credentials: 'include',
        headers,
      })
      if (res.ok) {
        const full = await res.json()
        const html = typeof full.html_content === 'string' ? full.html_content : ''
        setForm((f) => ({ ...f, html_content: html }))
        setModules(
          isEmailModules(full.modules_json) ? full.modules_json : htmlToModules(html)
        )
      }
    } catch {
      /* keep */
    }
  }

  const handleCancel = () => {
    setCreating(false)
    setEditing(null)
    setRecipientCount(null)
    setOneOffResult(null)
  }

  const handleSave = async () => {
    setFormError(null)
    if (!form.name.trim() || !form.slug.trim() || !form.subject.trim()) {
      setFormError('Name, slug, and subject are required')
      return
    }
    setSaving(true)
    try {
      const headers = await getAdminAuthHeaders()
      const url = editing
        ? `/api/admin/emails/templates/${encodeURIComponent(editing.slug)}`
        : '/api/admin/emails/templates'
      const method = editing ? 'PATCH' : 'POST'
      const body = editing
        ? {
            name: form.name.trim(),
            subject: form.subject.trim(),
            html_content: form.html_content,
            modules_json: modules,
            is_active: form.is_active,
          }
        : {
            name: form.name.trim(),
            slug: form.slug.trim(),
            subject: form.subject.trim(),
            html_content: form.html_content,
            modules_json: modules,
            is_active: form.is_active,
          }
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFormError(data.error ?? 'Failed to save')
        return
      }
      await fetchTemplates()
      setCreating(false)
      setEditing(null)
    } catch {
      setFormError('Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const handleSendTest = async () => {
    const slug = editing?.slug
    if (!slug) return
    const to = testEmail.trim()
    if (!to || !to.includes('@')) {
      setFormError('Enter a valid email address')
      return
    }
    setSendingTest(true)
    setFormError(null)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/emails/templates/${encodeURIComponent(slug)}/send-test`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ to }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFormError(data.error ?? 'Failed to send test')
        return
      }
    } catch {
      setFormError('Failed to send test')
    } finally {
      setSendingTest(false)
    }
  }

  if (loading) {
    return <div className="text-gray-500">Loading templates…</div>
  }

  if (error) {
    return <div className="text-red-500">{error}</div>
  }

  return (
    <div>
      <div className={`mb-6 flex items-center justify-between ${embedded ? '' : ''}`}>
        {!embedded && (
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Templates</h1>
            <p className="mt-1 text-sm text-gray-600">
              Shared email content library. Campaigns take a snapshot when you select a template.
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={handleCreate}
          className={`px-4 py-2 text-sm font-medium text-white bg-accent rounded-md hover:bg-accent-hover ${embedded ? 'ml-auto' : ''}`}
        >
          New template
        </button>
      </div>

      {(creating || editing) && (
        <div className="mb-8 bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            {editing ? 'Edit template' : 'New template'}
          </h2>
          {formError && (
            <p className="mb-4 text-sm text-red-600" role="alert">{formError}</p>
          )}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                placeholder="e.g. Welcome Email"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Slug</label>
              <input
                type="text"
                value={form.slug}
                onChange={(e) => setForm((f) => ({ ...f, slug: slugify(e.target.value) }))}
                disabled={!!editing}
                className="w-full rounded border border-gray-300 px-3 py-2 text-sm font-mono disabled:bg-gray-100"
                placeholder="welcome-email"
              />
              {editing && <p className="mt-1 text-xs text-gray-500">Slug cannot be changed after creation</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
              <input
                type="text"
                value={form.subject}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                placeholder="Welcome to FIBI"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Content</label>
              <p className="mb-2 text-xs text-gray-500">
                Drag modules to build the email. Personalisation:{' '}
                <code className="rounded bg-gray-100 px-1">{'{first_name}'}</code>,{' '}
                <code className="rounded bg-gray-100 px-1">{'{full_name}'}</code>
              </p>
              <EmailModuleBuilder
                modules={modules}
                onChange={(next, html) => {
                  setModules(next)
                  setForm((f) => ({ ...f, html_content: html }))
                }}
                disabled={saving}
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="is_active"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                className="rounded border-gray-300"
              />
              <label htmlFor="is_active" className="text-sm text-gray-700">
                Active (available for automations and campaigns)
              </label>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-accent rounded-md hover:bg-accent-hover disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50"
            >
              Cancel
            </button>
            {editing && (
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="test@example.com"
                  className="rounded border border-gray-300 px-3 py-2 text-sm w-48"
                />
                <button
                  type="button"
                  onClick={handleSendTest}
                  disabled={sendingTest}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
                >
                  {sendingTest ? 'Sending…' : 'Send test'}
                </button>
              </div>
            )}
          </div>

          {editing && (
            <div className="mt-8 pt-6 border-t border-gray-200">
              {!showOneOff ? (
                <button
                  type="button"
                  onClick={() => setShowOneOff(true)}
                  className="text-sm underline text-gray-600 hover:text-gray-900"
                >
                  Send this template now (one-off)…
                </button>
              ) : (
                <>
                  <h3 className="text-sm font-semibold text-gray-900 mb-1">
                    Send this template now
                  </h3>
                  <p className="text-sm text-amber-900 bg-amber-50 rounded-md px-3 py-2 mb-3">
                    Prefer a campaign for most sends — campaigns keep their own content snapshot.
                    This sends immediately and does not create a campaign record.
                  </p>
                  <label className="block mb-3 max-w-md">
                    <span className="text-sm text-gray-700">Saved segment (optional)</span>
                    <select
                      value={selectedSegmentId}
                      onChange={(e) => {
                        setSelectedSegmentId(e.target.value)
                        setRecipientCount(null)
                        setOneOffResult(null)
                      }}
                      className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    >
                      <option value="">Custom filters…</option>
                      {segments.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!selectedSegmentId && (
                    <div className="mb-3">
                      <AudienceConditionsForm
                        value={oneOffConditions}
                        onChange={(c) => {
                          setOneOffConditions(c)
                          setRecipientCount(null)
                          setOneOffResult(null)
                        }}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handlePreviewRecipients}
                      disabled={loadingRecipients}
                      className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
                    >
                      {loadingRecipients ? 'Loading…' : 'Preview count'}
                    </button>
                    {recipientCount !== null && (
                      <span className="text-sm text-gray-600">
                        {recipientCount} recipient{recipientCount !== 1 ? 's' : ''}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleSendOneOff}
                      disabled={sendingOneOff}
                      className="px-4 py-2 text-sm font-medium text-white bg-gray-800 hover:bg-gray-700 rounded disabled:opacity-50"
                    >
                      {sendingOneOff ? 'Sending…' : 'Confirm send'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOneOff(false)}
                      className="text-sm text-gray-500 underline"
                    >
                      Hide
                    </button>
                  </div>
                  {oneOffResult && (
                    <p className="mt-3 text-sm text-gray-700">
                      Sent {oneOffResult.sent}, skipped {oneOffResult.skipped}, failed{' '}
                      {oneOffResult.failed}
                      {oneOffResult.skippedRecent > 0 &&
                        `. ${oneOffResult.skippedRecent} skipped because they had this email in the last 24 hours.`}
                      {oneOffResult.errors[0] && (
                        <span className="mt-1 block text-red-600">{oneOffResult.errors[0]}</span>
                      )}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Slug</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Active</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Opened 30d</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {templates.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-gray-500 text-sm">
                  No templates yet.
                </td>
              </tr>
            ) : (
              templates.map((t) => (
                <tr key={t.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm font-medium text-gray-900">{t.name}</td>
                  <td className="px-6 py-4 text-sm font-mono text-gray-500">{t.slug}</td>
                  <td className="px-6 py-4 text-sm">{t.is_active ? 'Yes' : 'No'}</td>
                  <td className="px-6 py-4 text-sm text-gray-500">{t.opened_30d ?? 0}</td>
                  <td className="px-6 py-4 text-sm text-right">
                    <button
                      type="button"
                      onClick={() => handleEdit(t)}
                      className="text-gray-700 hover:text-gray-900 underline"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
