/** Shared campaign helpers that are safe to use in the browser. */

export type CampaignAudience = 'accounts' | 'mailing_list' | 'both'

export const CAMPAIGN_AUDIENCE_LABELS: Record<CampaignAudience, string> = {
  accounts: 'Accounts opted in',
  mailing_list: 'Mailing list subscribers',
  both: 'Both',
}

export function parseCampaignAudience(value: unknown): CampaignAudience {
  return value === 'mailing_list' || value === 'both' ? value : 'accounts'
}

export function audienceFromFilters(filters: unknown): CampaignAudience {
  if (!filters || typeof filters !== 'object') return 'accounts'
  return parseCampaignAudience((filters as { audience?: unknown }).audience)
}

/** A send that stopped without finishing. */
export function isStuckSending(campaign: { status: string; started_at?: string | null }): boolean {
  if (campaign.status !== 'sending' || !campaign.started_at) return false
  return Date.now() - Date.parse(campaign.started_at) > 15 * 60 * 1000
}

/** Some people have this email and the rest are still waiting. */
export function isPartlySent(campaign: { status: string; sent_count: number }): boolean {
  return (
    (campaign.sent_count ?? 0) > 0 &&
    ['draft', 'scheduled', 'failed', 'sending'].includes(campaign.status)
  )
}
