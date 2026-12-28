'use client'

import { useEffect, useState, useCallback } from 'react'
import { FooterAddressWarning } from '@/components/admin/EmailSafetyBanners'
import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'
import AdminConfirmDialog from '@/components/admin/AdminConfirmDialog'
import AudienceConditionsForm from '@/components/admin/AudienceConditionsForm'
import {
  type ConditionsForm,
  conditionsToForm,
  formToConditions,
} from '@/lib/email-conditions'

const TRIGGER_OPTIONS = [
  { value: 'user_confirmed', label: 'User confirmed' },
  { value: 'user_inactive', label: 'User inactive' },
  { value: 'place_added', label: 'Place added' },
  { value: 'itinerary_created', label: 'Itinerary created' },
  { value: 'manual', label: 'Manual' },
] as const

interface Automation {
  id: string
  name: string
  template_slug: string
  trigger_type: string
  conditions: Record<string, unknown>
  delay_hours: number
  is_active: boolean
}

interface Template {
  id: string
  name: string
  slug: string
}

function triggerLabel(value: string): string {
  return TRIGGER_OPTIONS.find((o) => o.value === value)?.label ?? value
}

function delayLabel(hours: number): string {
  if (!hours || hours <= 0) return 'Immediately'
  if (hours === 1) return 'Wait 1 hour'
  if (hours % 24 === 0) {
    const days = hours / 24
    return days === 1 ? 'Wait 1 day' : `Wait ${days} days`
  }
  return `Wait ${hours} hours`
}

export default function EmailAutomationsClient({ embedded = false }: { embedded?: boolean }) {
  const [footerOk, setFooterOk] = useState(true)
  const [automations, setAutomations] = useState<Automation[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Automation | null>(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({
    name: '',
    template_slug: '',
    trigger_type: 'user_confirmed',
    conditions: {} as ConditionsForm,
    delay_hours: 0,
    is_active: false,
  })
  const [saving, setSaving] = useState(false)
  const [runningId, setRunningId] = useState<string | null>(null)
  const [runResult, setRunResult] = useState<{
    sent: number
    skipped: number
    failed: number
    errors?: string[]
  } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmRunId, setConfirmRunId] = useState<string | null>(null)
  const [eligibleCount, setEligibleCount] = useState<number | null>(null)
  const [loadingEligible, setLoadingEligible] = useState(false)

  const fetchAutomations = useCallback(async () => {
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/emails/automations', {
        credentials: 'include',
        headers,
      })
      if (!res.ok) {
        setError(res.status === 403 ? 'Access denied' : 'Failed to load automations')
        return
      }
      const data = await res.json()
      setAutomations(data.automations ?? [])
      setFooterOk(data.footer_address_set !== false)
    } catch {
      setError('Failed to load automations')
    }
  }, [])

  const fetchTemplates = useCallback(async () => {
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch('/api/admin/emails/templates', {
        credentials: 'include',
        headers,
      })
      if (!res.ok) return
      const data = await res.json()
      setTemplates(data.templates ?? [])
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      await Promise.all([fetchAutomations(), fetchTemplates()])
      if (!cancelled) setLoading(false)
    }
    run()
    return () => {
      cancelled = true
    }
  }, [fetchAutomations, fetchTemplates])

  const handleCreate = () => {
    setCreating(true)
    setEditing(null)
    setForm({
      name: '',
      template_slug: templates[0]?.slug ?? '',
      trigger_type: 'user_confirmed',
      conditions: {},
      delay_hours: 0,
      is_active: false,
    })
    setFormError(null)
    setRunResult(null)
    setEligibleCount(null)
  }

  const handleEdit = (a: Automation) => {
    setEditing(a)
    setCreating(false)
    setForm({
      name: a.name,
      template_slug: a.template_slug,
      trigger_type: a.trigger_type,
      conditions: conditionsToForm(a.conditions),
      delay_hours: a.delay_hours,
      is_active: a.is_active,
    })
    setFormError(null)
    setRunResult(null)
    setEligibleCount(null)
  }

  const handleCancel = () => {
    setCreating(false)
    setEditing(null)
    setRunResult(null)
    setEligibleCount(null)
  }

  const previewEligible = async () => {
    setLoadingEligible(true)
    setEligibleCount(null)
    try {
      const headers = await getAdminAuthHeaders()
      const c = formToConditions(form.conditions)
      const params = new URLSearchParams()
      if (c.confirmed === true) params.set('confirmed', '1')
      if (typeof c.places_count_gt === 'number')
        params.set('places_count_gt', String(c.places_count_gt))
      if (typeof c.places_count_lt === 'number')
        params.set('places_count_lt', String(c.places_count_lt))
      if (typeof c.itineraries_count_gt === 'number')
        params.set('itineraries_count_gt', String(c.itineraries_count_gt))
      if (typeof c.last_login_days_gt === 'number')
        params.set('last_login_days_gt', String(c.last_login_days_gt))
      if (typeof c.created_days_gt === 'number')
        params.set('created_days_gt', String(c.created_days_gt))
      if (typeof c.created_days_lt === 'number')
        params.set('created_days_lt', String(c.created_days_lt))
      if (c.founding_followup_sent === true) params.set('founding_followup_sent', '1')
      if (c.founding_followup_sent === false) params.set('founding_followup_sent', '0')
      const qs = params.toString()
      const res = await fetch(`/api/admin/emails/recipients${qs ? `?${qs}` : ''}`, {
        credentials: 'include',
        headers,
      })
      if (!res.ok) {
        setFormError('Could not preview eligible people')
        return
      }
      const data = await res.json()
      setEligibleCount(data.count ?? 0)
    } catch {
      setFormError('Could not preview eligible people')
    } finally {
      setLoadingEligible(false)
    }
  }

  const handleSave = async () => {
    setFormError(null)
    if (!form.name.trim() || !form.template_slug || !form.trigger_type) {
      setFormError('Name, template, and trigger are required')
      return
    }
    setSaving(true)
    try {
      const headers = await getAdminAuthHeaders()
      const url = editing
        ? `/api/admin/emails/automations/${editing.id}`
        : '/api/admin/emails/automations'
      const method = editing ? 'PATCH' : 'POST'
      const body = {
        name: form.name.trim(),
        template_slug: form.template_slug,
        trigger_type: form.trigger_type,
        conditions: formToConditions(form.conditions),
        delay_hours: form.delay_hours,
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
      await fetchAutomations()
      setCreating(false)
      setEditing(null)
    } catch {
      setFormError('Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const handleRun = async (id: string) => {
    setRunResult(null)
    setRunningId(id)
    try {
      const headers = await getAdminAuthHeaders()
      const res = await fetch(`/api/admin/emails/automations/${id}/run`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setRunResult({
          sent: 0,
          skipped: 0,
          failed: 0,
          errors: [data.error ?? 'Failed to run'],
        })
        return
      }
      setRunResult({
        sent: data.sent ?? 0,
        skipped: data.skipped ?? 0,
        failed: data.failed ?? 0,
        errors: data.errors,
      })
    } catch {
      setRunResult({ sent: 0, skipped: 0, failed: 0, errors: ['Request failed'] })
    } finally {
      setRunningId(null)
    }
  }

  const templateName = (slug: string) =>
    templates.find((t) => t.slug === slug)?.name ?? slug

  if (loading) {
    return <div className="text-gray-500">Loading automations…</div>
  }

  if (error) {
    return <div className="text-red-500">{error}</div>
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        {!embedded && (
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Automations</h1>
            <p className="mt-1 text-sm text-gray-600">
              One-step flows: when something happens, wait, then send a template.
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={handleCreate}
          disabled={creating || !!editing}
          className={`px-4 py-2 text-sm font-medium text-white bg-accent rounded-md hover:bg-accent-hover disabled:opacity-50 ${embedded ? 'ml-auto' : ''}`}
        >
          Create automation
        </button>
      </div>

      {!footerOk && <FooterAddressWarning />}
      {runResult && !creating && !editing && (
        <div className="mb-4 rounded border bg-gray-50 p-4 text-sm text-gray-800" role="status">
          Sent: {runResult.sent}, Skipped: {runResult.skipped}, Failed: {runResult.failed}
          {runResult.errors && runResult.errors.length > 0 && (
            <ul className="mt-2 list-inside list-disc text-red-700">
              {runResult.errors.slice(0, 5).map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid gap-4 mb-8">
        {automations.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
            No automations yet. Create one to get started.
          </div>
        ) : (
          automations.map((a) => (
            <div
              key={a.id}
              className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-gray-900">{a.name}</h2>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        a.is_active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {a.is_active ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-gray-700">
                    <span className="rounded-md bg-sky-50 px-2.5 py-1 text-sky-900">
                      When: {triggerLabel(a.trigger_type)}
                    </span>
                    <span className="text-gray-300">→</span>
                    <span className="rounded-md bg-amber-50 px-2.5 py-1 text-amber-900">
                      {delayLabel(a.delay_hours)}
                    </span>
                    <span className="text-gray-300">→</span>
                    <span className="rounded-md bg-gray-100 px-2.5 py-1 text-gray-800">
                      Send: {templateName(a.template_slug)}
                    </span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleEdit(a)}
                    className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRunId(a.id)}
                    disabled={runningId !== null || !a.is_active}
                    className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
                  >
                    {runningId === a.id ? 'Running…' : 'Run now'}
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {(creating || editing) && (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 mb-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">
            {editing ? `Edit: ${editing.name}` : 'Create automation'}
          </h2>
          <p className="text-sm text-gray-600 mb-4">
            When: {triggerLabel(form.trigger_type)} → {delayLabel(form.delay_hours)} → Send:{' '}
            {form.template_slug ? templateName(form.template_slug) : '…'}
          </p>
          {formError && (
            <p className="mb-4 text-sm text-red-600" role="alert">
              {formError}
            </p>
          )}
          {runResult && (
            <div className="mb-4 p-4 rounded border bg-gray-50 text-sm text-gray-800">
              Sent: {runResult.sent}, Skipped: {runResult.skipped}, Failed: {runResult.failed}
              {runResult.errors && runResult.errors.length > 0 && (
                <ul className="mt-2 text-red-700 list-disc list-inside">
                  {runResult.errors.slice(0, 5).map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                placeholder="e.g. Welcome after confirm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Template</label>
              <select
                value={form.template_slug}
                onChange={(e) => setForm((f) => ({ ...f, template_slug: e.target.value }))}
                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="">Select template</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.slug}>
                    {t.name} ({t.slug})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">When</label>
                <select
                  value={form.trigger_type}
                  onChange={(e) => setForm((f) => ({ ...f, trigger_type: e.target.value }))}
                  className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                >
                  {TRIGGER_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Wait (hours)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.delay_hours}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      delay_hours: parseInt(e.target.value, 10) || 0,
                    }))
                  }
                  className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="border-t pt-4">
              <h3 className="text-sm font-medium text-gray-700 mb-2">Conditions (optional)</h3>
              <AudienceConditionsForm
                value={form.conditions}
                onChange={(conditions) => {
                  setForm((f) => ({ ...f, conditions }))
                  setEligibleCount(null)
                }}
              />
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={previewEligible}
                  disabled={loadingEligible}
                  className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
                >
                  {loadingEligible ? 'Checking…' : 'Preview eligible people'}
                </button>
                {eligibleCount != null && (
                  <span className="text-sm text-gray-700">
                    About {eligibleCount} people match these conditions (marketing opt-in
                    required).
                  </span>
                )}
              </div>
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
                Active
              </label>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-gray-800 hover:bg-gray-700 rounded disabled:opacity-50"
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
              <button
                type="button"
                onClick={() => setConfirmRunId(editing.id)}
                disabled={runningId !== null || !editing.is_active}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
              >
                {runningId === editing.id ? 'Running…' : 'Run now'}
              </button>
            )}
          </div>
        </div>
      )}

      <AdminConfirmDialog
        open={!!confirmRunId}
        title="Run this automation now?"
        body={
          confirmRunId
            ? `This will evaluate “${automations.find((a) => a.id === confirmRunId)?.name ?? 'this automation'}” against eligible people (marketing opt-in, throttle and template rules apply), then send matching emails. Continue?`
            : ''
        }
        confirmLabel="Run now"
        busy={runningId !== null}
        onCancel={() => setConfirmRunId(null)}
        onConfirm={() => {
          const id = confirmRunId
          setConfirmRunId(null)
          if (id) void handleRun(id)
        }}
      />
    </div>
  )
}
