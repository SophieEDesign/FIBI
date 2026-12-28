import { describe, expect, it } from 'vitest'
import { publicAuthHref, safeRedirectPath } from '@/lib/auth-redirect'

describe('publicAuthHref', () => {
  it('returns board visitors to the board save flow', () => {
    for (const target of ['/login', '/signup'] as const) {
      const href = new URL(publicAuthHref(target, '/board/cornwall-escapes'), 'https://www.fibi.world')
      expect(href.pathname).toBe(target)
      expect(safeRedirectPath(href.searchParams.get('redirect'))).toBe('/board/cornwall-escapes?save=1')
    }
  })

  it('leaves other public pages unchanged', () => {
    expect(publicAuthHref('/login', '/discover')).toBe('/login')
    expect(publicAuthHref('/signup', '/collections')).toBe('/signup')
    expect(publicAuthHref('/signup', null)).toBe('/signup')
  })
})

describe('safeRedirectPath', () => {
  it('keeps ordinary in-app paths', () => {
    expect(safeRedirectPath('/app/calendar?trip=1')).toBe('/app/calendar?trip=1')
    expect(safeRedirectPath('%2Fadd')).toBe('/add')
  })

  it('rejects paths that would leave the site', () => {
    for (const path of ['https://example.com', '//example.com', '/\\example.com', '/\t/example.com', '/a/..//example.com', 'app']) {
      expect(safeRedirectPath(path)).toBeNull()
    }
  })
})
