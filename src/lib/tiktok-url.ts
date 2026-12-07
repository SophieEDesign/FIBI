/**
 * Client-safe TikTok URL checks. No Node / SSRF fetch imports.
 */
import { hostnameAllowedBySuffix } from '@/lib/ssrf-shared'

export function isTikTokUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase()
    return hostnameAllowedBySuffix(host, ['tiktok.com'])
  } catch {
    return false
  }
}
