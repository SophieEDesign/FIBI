/** Client-safe thumbnail helpers (no Node / SSRF fetch imports). */

/** True when the URL is already on our public screenshots bucket. */
export function isHostedThumbnailUrl(url: string | null | undefined): boolean {
  if (!url) return false
  try {
    const parsed = new URL(url)
    return (
      parsed.pathname.includes('/storage/v1/object/public/screenshots/') ||
      (parsed.hostname.includes('supabase.co') &&
        parsed.pathname.includes('/screenshots/'))
    )
  } catch {
    return false
  }
}

/** Client helper: ask the API to rehost a thumbnail (cookie session). */
export async function requestPersistThumbnail(
  itemId: string,
  imageUrl?: string | null
): Promise<string | null> {
  try {
    const response = await fetch('/api/persist-thumbnail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        itemId,
        ...(imageUrl ? { imageUrl } : {}),
      }),
    })
    if (!response.ok) return null
    const data = await response.json()
    // A 200 with persisted:false means the CDN URL was kept. Callers must
    // treat that as failure so they can fetch a fresh preview.
    if (data.persisted === false) return null
    const next = typeof data.thumbnail_url === 'string' ? data.thumbnail_url : null
    if (!next) return null
    if (data.persisted || data.already_hosted || isHostedThumbnailUrl(next)) return next
    return null
  } catch {
    return null
  }
}
