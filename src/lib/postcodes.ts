/**
 * UK postcode centroid lookup via the free Postcodes.io API (ONS open data).
 * Used only after the user saves a postcode. Failure leaves coordinates empty.
 */

export interface PostcodePoint {
  latitude: number
  longitude: number
  postcode: string
}

export async function lookupUkPostcode(postcode: string): Promise<PostcodePoint | null> {
  const compact = postcode.replace(/\s+/g, '').toUpperCase()
  if (!/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(compact)) return null

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4000)
  try {
    const response = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(compact)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return null
    const body = (await response.json()) as {
      result?: { latitude?: number; longitude?: number; postcode?: string }
    }
    const latitude = body.result?.latitude
    const longitude = body.result?.longitude
    if (typeof latitude !== 'number' || typeof longitude !== 'number') return null
    return {
      latitude,
      longitude,
      postcode: body.result?.postcode || postcode.toUpperCase(),
    }
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}
