import type { MetadataRoute } from 'next'
import { normalizeSiteUrl } from '@/lib/utils'

function getBaseUrl(): string {
  if (typeof process !== 'undefined') {
    if (process.env.NEXT_PUBLIC_SITE_URL) {
      return normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL)
    }
    if (process.env.VERCEL_URL) {
      return normalizeSiteUrl(`https://${process.env.VERCEL_URL}`)
    }
  }
  return 'https://fibi.world'
}

const PRIVATE_PATHS = ['/app', '/dashboard', '/api', '/auth', '/item', '/profile', '/*?*from=']

/** Main search + AI crawlers. Private app areas stay blocked for all. */
const AI_USER_AGENTS = [
  'GPTBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'PerplexityBot',
  'ClaudeBot',
  'anthropic-ai',
  'Google-Extended',
  'Applebot-Extended',
  'Googlebot',
  'Bingbot',
]

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getBaseUrl()
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: PRIVATE_PATHS,
      },
      ...AI_USER_AGENTS.map((userAgent) => ({
        userAgent,
        allow: '/',
        disallow: PRIVATE_PATHS,
      })),
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  }
}
