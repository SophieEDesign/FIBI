/** UUID v4 regex for validating user IDs and similar */
export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/**
 * Strip a trailing slash so `${siteUrl}/path` never becomes `//path`.
 * NEXT_PUBLIC_SITE_URL is often set with a trailing slash in hosting dashboards.
 */
export function normalizeSiteUrl(url: string): string {
  return url.replace(/\/+$/, '')
}

/**
 * Get the site URL for redirects (production or development)
 * Checks for NEXT_PUBLIC_SITE_URL, VERCEL_URL, or falls back to window.location.origin
 */
export function getSiteUrl(): string {
  // Client-side: use window.location.origin (most reliable for browser context)
  if (typeof window !== 'undefined') {
    return normalizeSiteUrl(window.location.origin)
  }

  // Server-side: check environment variables
  if (typeof process !== 'undefined') {
    // Check for explicit site URL environment variable (highest priority)
    if (process.env.NEXT_PUBLIC_SITE_URL) {
      return normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL)
    }

    // Check for Vercel URL (automatically set by Vercel)
    if (process.env.VERCEL_URL) {
      return normalizeSiteUrl(`https://${process.env.VERCEL_URL}`)
    }
  }

  // Fallback (shouldn't happen in normal operation)
  return 'http://localhost:3000'
}

export function detectPlatform(url: string): string {
  try {
    const hostname = new URL(url).hostname.toLowerCase()
    if (hostname.includes('tiktok.com')) return 'TikTok'
    if (hostname.includes('instagram.com')) return 'Instagram'
    if (hostname.includes('youtube.com') || hostname.includes('youtu.be')) return 'YouTube'
    if (hostname.includes('facebook.com') || hostname.includes('fb.com')) return 'Facebook'
    if (hostname.includes('twitter.com') || hostname.includes('x.com')) return 'Twitter'
    if (hostname.includes('pinterest.com')) return 'Pinterest'
    if (hostname.includes('reddit.com')) return 'Reddit'
    if (hostname.includes('linkedin.com')) return 'LinkedIn'
    // Extract domain name for better display
    const domain = hostname.replace('www.', '').split('.')[0]
    return domain.charAt(0).toUpperCase() + domain.slice(1)
  } catch {
    return 'Other'
  }
}

/**
 * Detect if user is on a mobile device
 * Checks for touch capability and screen width
 */
export function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false
  // Check for touch capability (more reliable than user agent)
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0
  // Check screen width (mobile is typically < 768px)
  const isSmallScreen = window.innerWidth < 768
  return hasTouch && isSmallScreen
}

export function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace('www.', '')
  } catch {
    return url
  }
}

/** Decode common HTML entities and numeric character references in scraped titles/captions. */
export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&raquo;/gi, '\u00BB')
    .replace(/&laquo;/gi, '\u00AB')
    .replace(/&mdash;/gi, '\u2014')
    .replace(/&ndash;/gi, '\u2013')
    .replace(/&hellip;/gi, '\u2026')
    .replace(/&rsquo;/gi, '\u2019')
    .replace(/&lsquo;/gi, '\u2018')
    .replace(/&rdquo;/gi, '\u201D')
    .replace(/&ldquo;/gi, '\u201C')
    .replace(/&bull;/gi, '\u2022')
    .replace(/&middot;/gi, '\u00B7')
    .replace(/&times;/gi, '\u00D7')
    .replace(/&deg;/gi, '\u00B0')
    .replace(/&euro;/gi, '\u20AC')
    .replace(/&pound;/gi, '\u00A3')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#8216;/g, '\u2018')
    .replace(/&#8217;/g, '\u2019')
    .replace(/&#8220;/g, '\u201C')
    .replace(/&#8221;/g, '\u201D')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code)
      return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : _
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = Number.parseInt(hex, 16)
      return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : _
    })
}

/** Decode entities and collapse whitespace for user-facing scraped text. */
export function cleanDisplayText(text: string | null | undefined): string {
  if (!text) return ''
  return decodeHtmlEntities(text).replace(/\s+/g, ' ').trim()
}

/**
 * Clean Open Graph title by removing platform noise
 * Removes common patterns like "TikTok", "Instagram", "Watch this video", etc.
 */
export function cleanOGTitle(title: string | null | undefined): string | null {
  if (!title) return null

  let cleaned = decodeHtmlEntities(title).replace(/\s+/g, ' ').trim()

  // Remove platform-specific prefixes/suffixes
  const platformPatterns = [
    /^TikTok\s*[-–—]\s*/i,
    /^Instagram\s*[-–—]\s*/i,
    /^YouTube\s*[-–—]\s*/i,
    /^Facebook\s*[-–—]\s*/i,
    /^Meta\s*[-–—]\s*/i,
    /\s*[-–—]\s*TikTok$/i,
    /\s*[-–—]\s*Instagram$/i,
    /\s*[-–—]\s*YouTube$/i,
    /\s*[-–—]\s*Facebook$/i,
    /\s*[-–—]\s*Meta$/i,
    /^Watch\s+this\s+video\s*[-–—:]\s*/i,
    /^Watch\s*[-–—:]\s*/i,
    /^Video\s*[-–—:]\s*/i,
  ]

  platformPatterns.forEach((pattern) => {
    cleaned = cleaned.replace(pattern, '')
  })

  cleaned = cleaned.trim()

  // Full captions often land in the title field — keep a short first beat.
  if (cleaned.length > 90) {
    const sentence = cleaned.match(/^(.{20,90}?[.!?])(?:\s|$)/)
    if (sentence?.[1]) {
      cleaned = sentence[1].trim()
    } else {
      const cut = cleaned.slice(0, 90)
      const lastSpace = cut.lastIndexOf(' ')
      cleaned = (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim()
      if (!/[.!?]$/.test(cleaned)) cleaned = `${cleaned}…`
    }
  }

  return cleaned || null
}

/**
 * True if the (cleaned) title is only a generic platform name and should not be used as the item title.
 * Use with cleanOGTitle first: isGenericOgTitle(cleanOGTitle(metadata.title))
 */
export function isGenericOgTitle(title: string | null | undefined): boolean {
  if (!title || !title.trim()) return true
  const t = decodeHtmlEntities(title).trim().toLowerCase().replace(/\s+/g, ' ')
  return (
    t === 'instagram' ||
    t === 'facebook' ||
    t === 'meta' ||
    t === 'tiktok' ||
    t === 'youtube' ||
    t === 'make your day' ||
    /^tiktok\s*[-–—]\s*make your day$/.test(t) ||
    /^instagram\s*[-–—]\s*(photo|video|post|reel)?$/.test(t) ||
    /^experience from\s+/i.test(t) ||
    /^place from\s+/i.test(t)
  )
}

/**
 * Prefer a real place name over a noisy social title when showing cards.
 */
export function displayExperienceTitle(input: {
  title?: string | null
  place_name?: string | null
  url?: string | null
}): string {
  const cleaned = cleanOGTitle(input.title)
  if (cleaned && !isGenericOgTitle(cleaned)) return cleaned
  if (input.place_name?.trim()) return input.place_name.trim()
  if (input.url) return generateHostnameTitle(input.url)
  return 'Untitled experience'
}

/**
 * Generate a fallback title from hostname
 * e.g. "Experience from tiktok.com"
 */
export function generateHostnameTitle(url: string): string {
  try {
    const hostname = getHostname(url)
    return `Experience from ${hostname}`
  } catch {
    return 'Experience from unknown source'
  }
}

/**
 * Extract place information from Google Maps URLs
 * Supports various Google Maps URL formats:
 * - https://maps.google.com/?q=Place+Name
 * - https://www.google.com/maps/place/Place+Name/@lat,lng
 * - https://www.google.com/maps/search/?api=1&query=lat,lng
 * - https://maps.google.com/maps?q=lat,lng
 */
export function extractGoogleMapsPlace(url: string): {
  placeName: string | null
  coordinates: { lat: number; lng: number } | null
  query: string | null
} {
  try {
    const urlObj = new URL(url)
    const hostname = urlObj.hostname.toLowerCase()
    
    // Check if it's a Google Maps URL
    if (!hostname.includes('google.com') && !hostname.includes('maps.google')) {
      return { placeName: null, coordinates: null, query: null }
    }

    // Format 1: /maps/place/Place+Name/@lat,lng
    const placeMatch = urlObj.pathname.match(/\/maps\/place\/([^/@]+)/)
    if (placeMatch) {
      const placeName = decodeURIComponent(placeMatch[1].replace(/\+/g, ' '))
      
      // Try to extract coordinates from @lat,lng in pathname
      const coordMatch = urlObj.pathname.match(/@(-?\d+\.?\d*),(-?\d+\.?\d*)/)
      if (coordMatch) {
        const lat = parseFloat(coordMatch[1])
        const lng = parseFloat(coordMatch[2])
        if (!isNaN(lat) && !isNaN(lng)) {
          return { placeName, coordinates: { lat, lng }, query: placeName }
        }
      }
      
      return { placeName, coordinates: null, query: placeName }
    }

    // Format 2: ?q=query or ?q=lat,lng
    const qParam = urlObj.searchParams.get('q')
    if (qParam) {
      // Check if it's coordinates (lat,lng format)
      const coordMatch = qParam.match(/^(-?\d+\.?\d*),(-?\d+\.?\d*)$/)
      if (coordMatch) {
        const lat = parseFloat(coordMatch[1])
        const lng = parseFloat(coordMatch[2])
        if (!isNaN(lat) && !isNaN(lng)) {
          return { placeName: null, coordinates: { lat, lng }, query: qParam }
        }
      }
      
      // Otherwise it's a place name query
      const placeName = decodeURIComponent(qParam.replace(/\+/g, ' '))
      return { placeName, coordinates: null, query: placeName }
    }

    // Format 3: /maps/search/?api=1&query=lat,lng or query=Place+Name
    if (urlObj.pathname.includes('/maps/search')) {
      const queryParam = urlObj.searchParams.get('query')
      if (queryParam) {
        // Check if it's coordinates
        const coordMatch = queryParam.match(/^(-?\d+\.?\d*),(-?\d+\.?\d*)$/)
        if (coordMatch) {
          const lat = parseFloat(coordMatch[1])
          const lng = parseFloat(coordMatch[2])
          if (!isNaN(lat) && !isNaN(lng)) {
            return { placeName: null, coordinates: { lat, lng }, query: queryParam }
          }
        }
        
        // Otherwise it's a place name
        const placeName = decodeURIComponent(queryParam.replace(/\+/g, ' '))
        return { placeName, coordinates: null, query: placeName }
      }
    }

    return { placeName: null, coordinates: null, query: null }
  } catch {
    return { placeName: null, coordinates: null, query: null }
  }
}

/**
 * Google Places API response types
 */
export interface GooglePlace {
  place_id: string
  name: string
  formatted_address: string
  geometry: {
    location: {
      lat: number
      lng: number
    }
  }
  address_components: Array<{
    long_name: string
    short_name: string
    types: string[]
  }>
}

export interface GooglePlacesSearchResult {
  place: GooglePlace | null
  city: string | null
  country: string | null
}

/**
 * Search Google Places API for a location by text query
 * Returns place details if a confident match is found
 */
export async function searchGooglePlaces(
  query: string,
  apiKey?: string
): Promise<GooglePlacesSearchResult> {
  if (!apiKey || !query.trim()) {
    return { place: null, city: null, country: null }
  }

  try {
    // Use Google Places Text Search API
    const response = await fetch(
      `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&key=${apiKey}`
    )

    if (!response.ok) {
      console.warn('Google Places API request failed:', response.status)
      return { place: null, city: null, country: null }
    }

    const data = await response.json()

    // Only return if we have a confident result
    if (data.status === 'OK' && data.results && data.results.length > 0) {
      const firstResult = data.results[0]
      
      // Extract city and country from address components
      let city: string | null = null
      let country: string | null = null

      if (firstResult.address_components) {
        for (const component of firstResult.address_components) {
          if (component.types.includes('locality') || component.types.includes('administrative_area_level_1')) {
            city = component.long_name
          }
          if (component.types.includes('country')) {
            country = component.long_name
          }
        }
      }

      return {
        place: {
          place_id: firstResult.place_id,
          name: firstResult.name,
          formatted_address: firstResult.formatted_address,
          geometry: {
            location: {
              lat: firstResult.geometry.location.lat,
              lng: firstResult.geometry.location.lng,
            },
          },
          address_components: firstResult.address_components || [],
        },
        city,
        country,
      }
    }

    return { place: null, city: null, country: null }
  } catch (error) {
    console.warn('Error searching Google Places:', error)
    return { place: null, city: null, country: null }
  }
}

/**
 * Upload a screenshot image to Supabase Storage
 * @param file - The image file to upload
 * @param userId - The user's ID
 * @param itemId - The item's ID (optional, for existing items)
 * @param supabase - Supabase client instance
 * @returns Public URL of the uploaded image, or null if upload fails
 */
export async function uploadScreenshot(
  file: File,
  userId: string,
  itemId: string | null,
  supabase: ReturnType<typeof import('@/lib/supabase/client').createClient>
): Promise<string | null> {
  try {
    // Validate file type
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
    if (!validTypes.includes(file.type)) {
      throw new Error('Invalid file type. Please use JPG, PNG, or WebP.')
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024 // 5MB
    if (file.size > maxSize) {
      throw new Error('File size too large. Maximum size is 5MB.')
    }

    // Generate file path: screenshots/{userId}/{itemId or timestamp}.{ext}
    const fileExt = file.name.split('.').pop() || 'jpg'
    const fileName = itemId || `temp-${Date.now()}`
    const filePath = `${userId}/${fileName}.${fileExt}`

    // Upload to Supabase Storage
    const { data, error } = await supabase.storage
      .from('screenshots')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: true,
      })

    if (error) {
      // Provide helpful error message for missing bucket
      if (error.message?.includes('Bucket not found') || error.message?.includes('not found')) {
        throw new Error('Storage bucket "screenshots" not found. Please create it in your Supabase dashboard under Storage.')
      }
      throw error
    }

    // Get public URL
    const { data: urlData } = supabase.storage
      .from('screenshots')
      .getPublicUrl(filePath)

    return urlData.publicUrl
  } catch (error: any) {
    console.error('Error uploading screenshot:', error)
    // Re-throw with helpful message for bucket errors
    if (error.message?.includes('Bucket not found') || error.message?.includes('not found')) {
      throw new Error('Storage bucket "screenshots" not found. Please create it in your Supabase dashboard under Storage.')
    }
    throw error
  }
}

