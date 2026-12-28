/** UTM tags for FIBI links in marketing emails. */

const FIBI_HOSTS = new Set(['fibi.world', 'www.fibi.world'])

const SKIPPED_PATHS = ['/unsubscribe', '/api/', '/mailing-list/confirm', '/auth/', '/reset-password']

export function slugifyUtmCampaign(value: string): string {
  return (
    value
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '-')
      .replace(/^[-_]+|[-_]+$/g, '')
      .slice(0, 80) || 'campaign'
  )
}

/** Add email UTM tags to a FIBI link. Other links, and links already tagged, come back unchanged. */
export function addEmailUtm(url: string, campaign: string): string {
  if (!/^https?:\/\//i.test(url.trim())) return url
  let parsed: URL
  try {
    parsed = new URL(url.trim())
  } catch {
    return url
  }
  if (!FIBI_HOSTS.has(parsed.hostname.toLowerCase())) return url
  const path = parsed.pathname.toLowerCase()
  if (SKIPPED_PATHS.some((prefix) => path.startsWith(prefix))) return url
  if ([...parsed.searchParams.keys()].some((key) => key.toLowerCase().startsWith('utm_'))) return url

  parsed.searchParams.set('utm_source', 'email')
  parsed.searchParams.set('utm_medium', 'email')
  parsed.searchParams.set('utm_campaign', slugifyUtmCampaign(campaign))
  return parsed.toString()
}

/** Tag every FIBI href in an email body. */
export function addUtmToEmailHtml(html: string, campaign: string): string {
  return html.replace(/(\bhref\s*=\s*)(["'])(.*?)\2/gi, (whole, prefix: string, quote: string, raw: string) => {
    const decoded = raw.replace(/&amp;/gi, '&')
    const tagged = addEmailUtm(decoded, campaign)
    if (tagged === decoded) return whole
    return `${prefix}${quote}${tagged.replace(/&/g, '&amp;')}${quote}`
  })
}
