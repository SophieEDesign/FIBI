'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { adminFetch, BTN_SECONDARY, downloadCsv, errorText } from '@/components/admin/admin-ui'
import type { SegmentCampaign } from '@/lib/segment-campaign'

/** Export CSV and "Create campaign for this segment". Creates a draft only. */
export default function SegmentActions({ exportUrl, campaign }: { exportUrl: string; campaign: SegmentCampaign }) {
  const router = useRouter()
  const [busy, setBusy] = useState<'export' | 'campaign' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = async (kind: 'export' | 'campaign', task: () => Promise<void>) => {
    setBusy(kind)
    setError(null)
    try {
      await task()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(null)
    }
  }

  const createDraft = async () => {
    if (!campaign.ok) return
    const { templates } = await adminFetch<{ templates?: { slug: string; subject?: string }[] }>(
      '/api/admin/emails/templates'
    )
    const template = templates?.[0]
    if (!template) {
      setError('Add a template first, then create an email.')
      return
    }
    const data = await adminFetch<{ campaign: { id: string } }>('/api/admin/emails/campaigns', 'POST', {
      name: campaign.name,
      subject: template.subject || campaign.name,
      template_slug: template.slug,
      from_name: 'Sophie at FIBI',
      from_email: 'hello@fibi.world',
      status: 'draft',
      filters: campaign.filters,
    })
    router.push(`/app/admin/emails/campaigns/${data.campaign.id}`)
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={BTN_SECONDARY}
          disabled={busy !== null}
          onClick={() => run('export', () => downloadCsv(exportUrl))}
        >
          {busy === 'export' ? 'Exporting…' : 'Export CSV'}
        </button>
        <button
          type="button"
          className={BTN_SECONDARY}
          disabled={busy !== null || !campaign.ok}
          title={campaign.ok ? undefined : campaign.reason}
          onClick={() => run('campaign', createDraft)}
        >
          {busy === 'campaign' ? 'Creating draft…' : 'Create campaign for this segment'}
        </button>
      </div>
      {!campaign.ok && <p className="text-xs text-[#8A857A]">{campaign.reason}</p>}
      {error && (
        <p className="text-xs text-[#9C3226]" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
