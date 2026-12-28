import { readFileSync } from 'fs'
import path from 'path'
import vm from 'vm'
import { afterEach, describe, it, expect, vi } from 'vitest'
import { GET } from '@/app/api/version/route'
import { isOutdatedBuild } from '@/components/AppUpdateCheck'

afterEach(() => vi.unstubAllEnvs())

describe('GET /api/version', () => {
  it('returns 200 and version object', async () => {
    const res = await GET()
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data).toHaveProperty('version')
    expect(typeof data.version).toBe('string')
  })

  it('returns the build being served', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_BUILD', 'dpl_new')
    const data = await (await GET()).json()
    expect(data.build).toBe('dpl_new')
  })
})

describe('isOutdatedBuild', () => {
  it('only flags a page running a different build', () => {
    expect(isOutdatedBuild('dpl_old', 'dpl_new')).toBe(true)
    expect(isOutdatedBuild('dpl_new', 'dpl_new')).toBe(false)
    expect(isOutdatedBuild('', 'dpl_new')).toBe(false)
    expect(isOutdatedBuild('dpl_old', '')).toBe(false)
    expect(isOutdatedBuild('dpl_old', undefined)).toBe(false)
  })
})

describe('service worker', () => {
  it('leaves Next.js files to the browser cache', () => {
    const handlers: Record<string, (event: any) => void> = {}
    vm.runInNewContext(readFileSync(path.resolve(__dirname, '../../public/sw.js'), 'utf8'), {
      self: {
        location: { origin: 'https://www.fibi.world' },
        addEventListener: (name: string, fn: (event: any) => void) => (handlers[name] = fn),
      },
      caches: { match: async () => ({}) },
      URL,
    })
    const intercepted = (pathname: string) => {
      const respondWith = vi.fn()
      handlers.fetch({
        request: { url: `https://www.fibi.world${pathname}`, mode: 'no-cors', destination: 'script', redirect: 'follow', method: 'GET' },
        respondWith,
      })
      return respondWith.mock.calls.length > 0
    }
    expect(intercepted('/_next/static/chunks/app/(protected)/app/calendar/page.js')).toBe(false)
    expect(intercepted('/icon-192.png')).toBe(true)
  })
})
