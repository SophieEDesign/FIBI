import type { SupabaseClient } from '@supabase/supabase-js'

/** FIBI's own promo and logo images, which should never stand in for a place photo. */
const BRAND_ASSETS = [
  { name: 'hero-image.png', size: 1907845, md5: 'fd5ec388dfef79458e9d31e412de575c', sha256: 'a867f7a0022923e24eb8d5eafe8c7daf7afb3e799ccb7fa318e35e1be8800bf4' },
  { name: 'fibi.world.png', size: 451784, md5: 'ca23e5a9a7df139aff2c19bf9dae0aae', sha256: 'd9df095b02f7bb20907bafdc6435874476adce78bb0c16464882377cf66fedb8' },
  { name: 'fibi logo.png', size: 16213, md5: '0df6cdc46864b90967147c2628734f44', sha256: '27cdf565f6f61ea66c031a7e89f9f9f1c474d103df31e405631b1686f59c9191' },
  { name: 'fibi logo light.png', size: 17246, md5: '258c2c847819671d041bc4138e0bfc61', sha256: '1fb9e303dd32b4b38af5e7ab7e3d1f528833558f6498305a046e0cfcc16766ba' },
  { name: 'fibi-mark.png', size: 15444, md5: 'b5371fca50c178539ee5fc755110aba1', sha256: 'd0be164229f732653079aa18d19b5f62dc00f7cd4a2d4576d5395b8b4fa0f213' },
  { name: 'apple-touch-icon.png', size: 11458, md5: '43eaffa7270c9b8148a63b5a44fad450', sha256: '7649bf19d8b7b1cd014f687403ae13d0ca1291a7246d426d613f747502b3007a' },
  { name: 'icon-192.png', size: 12522, md5: '4d3608b1e5a04ece2597cf95bca0053c', sha256: '29abce3b1e9a94a49fbd23afc18ec81c9f98d861d43a4547ebce9bb770fb5405' },
  { name: 'icon-512.png', size: 29834, md5: '5cb534566ae406f86ccc55cc2269ee06', sha256: '6e09baaa891f042f12b8095fe8618daa8fd12c8dd8893d7bdede4388003e0d12' },
  { name: 'icon.svg', size: -1, md5: '', sha256: '' },
]

/** Generic icon names only count as ours when they come from FIBI itself. */
const GENERIC_NAMES = new Set(['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon.svg'])
const NAMES = new Set(BRAND_ASSETS.map((a) => a.name))
const MD5S = new Set(BRAND_ASSETS.map((a) => a.md5).filter(Boolean))
const SHA256S = new Set(BRAND_ASSETS.map((a) => a.sha256).filter(Boolean))
const SIZES = new Set(BRAND_ASSETS.map((a) => a.size))

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** True when the URL points at one of FIBI's own brand images by filename. */
export function isBrandAssetUrl(url: string | null | undefined): boolean {
  const value = url?.trim()
  if (!value) return false
  let parsed: URL
  try {
    parsed = new URL(value, 'https://fibi.local')
  } catch {
    return false
  }
  if (parsed.pathname === '/api/image-proxy') {
    const inner = parsed.searchParams.get('url')
    return !!inner && inner !== value && isBrandAssetUrl(inner)
  }
  const file = safeDecode(parsed.pathname.split('/').pop() || '').toLowerCase()
  if (!NAMES.has(file)) return false
  if (!GENERIC_NAMES.has(file)) return true
  const host = parsed.hostname.toLowerCase()
  return host === 'fibi.local' || host === 'fibi.world' || host.endsWith('.fibi.world') || host === 'localhost'
}

/** True when a storage eTag matches a brand image. */
export function isBrandAssetEtag(etag: string | null | undefined): boolean {
  if (!etag) return false
  return MD5S.has(etag.replace(/^W\//, '').replace(/"/g, '').trim().toLowerCase())
}

/** True when these bytes are an exact copy of a brand image. */
export async function isBrandAssetBytes(bytes: ArrayBuffer): Promise<boolean> {
  if (!SIZES.has(bytes.byteLength) || !globalThis.crypto?.subtle) return false
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  return SHA256S.has(hex)
}

function tripCoverFolder(url: string): { folder: string; file: string } | null {
  const match = url.match(/\/storage\/v1\/object\/public\/screenshots\/([^/?#]+)\/trip-covers\/([^/?#]+)/)
  return match ? { folder: `${match[1]}/trip-covers`, file: safeDecode(match[2]) } : null
}

/** Uploaded trip covers that are renamed copies of a brand image. */
export async function findBrandTripCovers(
  supabase: SupabaseClient,
  urls: Array<string | null | undefined>
): Promise<string[]> {
  const byFolder = new Map<string, Map<string, string[]>>()
  for (const url of urls) {
    const parsed = url ? tripCoverFolder(url) : null
    if (!url || !parsed) continue
    const files = byFolder.get(parsed.folder) ?? new Map<string, string[]>()
    files.set(parsed.file, [...(files.get(parsed.file) ?? []), url])
    byFolder.set(parsed.folder, files)
  }
  const found: string[] = []
  await Promise.all(
    [...byFolder].map(async ([folder, files]) => {
      try {
        const { data } = await supabase.storage.from('screenshots').list(folder, { limit: 1000 })
        for (const object of data ?? []) {
          if (isBrandAssetEtag(object.metadata?.eTag)) found.push(...(files.get(object.name) ?? []))
        }
      } catch {
        // Leave the cover as it is if storage can't be read.
      }
    })
  )
  return found
}
