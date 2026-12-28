import { describe, expect, it } from 'vitest'
import { addEmailUtm, addUtmToEmailHtml, slugifyUtmCampaign } from '@/lib/email-utm'
import { buildBoardDigestModules } from '@/lib/board-digest'
import { buildEmailModules } from '@/lib/experiences/marketing-copy'

describe('email UTM helper', () => {
  it('tags FIBI links', () => {
    for (const host of ['fibi.world', 'www.fibi.world']) {
      const url = new URL(addEmailUtm(`https://${host}/collections?x=1`, 'Spring Digest!'))
      expect(url.searchParams.get('x')).toBe('1')
      expect(url.searchParams.get('utm_source')).toBe('email')
      expect(url.searchParams.get('utm_medium')).toBe('email')
      expect(url.searchParams.get('utm_campaign')).toBe('spring-digest')
    }
  })

  it('leaves unsubscribe, mailto and external links alone', () => {
    for (const url of [
      'https://www.fibi.world/unsubscribe?token=abc',
      'https://fibi.world/api/unsubscribe?token=abc',
      'https://www.fibi.world/mailing-list/confirm?token=abc',
      'mailto:hello@fibi.world',
      'https://example.com/app',
      'https://fibi.world.example.com/',
    ]) {
      expect(addEmailUtm(url, 'x')).toBe(url)
    }
  })

  it('does not duplicate existing tags', () => {
    const once = addEmailUtm('https://fibi.world/app', 'one')
    expect(addEmailUtm(once, 'two')).toBe(once)
    const html = addUtmToEmailHtml('<a href="https://fibi.world/app?a=1&amp;b=2">Go</a>', 'one')
    expect(html).toContain('b=2&amp;utm_source=email')
    expect(addUtmToEmailHtml(html, 'two')).toBe(html)
  })

  it('keeps underscores in campaign names', () => {
    expect(slugifyUtmCampaign('content_studio')).toBe('content_studio')
  })

  it('tags Content Studio email drafts', () => {
    const modules = buildEmailModules({
      id: '1', slug: 'beach', name: 'Beach', summary: null, description: null, city: null, region: null,
      country: null, tags: [], price_status: 'free', official_url: null, seo_title: null,
      seo_description: null, image_alt_candidate: null,
    })
    expect(modules.find((m) => m.type === 'button')?.url).toContain('utm_campaign=content_studio')
  })
})

describe('board digest', () => {
  it('uses the featured board and up to three published places', () => {
    const board = (slug: string, featured: boolean) => ({
      id: slug, name: slug, public_description: null, cover_image_url: null, published_at: '',
      public_slug: slug, author_name: 'A', place_count: 4, directory_featured: featured, primary_city: null,
    })
    const place = (slug: string, experienceId: string | null) =>
      ({ id: slug, slug, title: slug, where: 'Dorset', summary: 'Calm', experienceId }) as any
    const { modules } = buildBoardDigestModules(
      [board('plain', false), board('star', true)] as any,
      [place('fallback', null), place('a', '1'), place('b', '2'), place('c', '3'), place('d', '4')],
      'https://www.fibi.world'
    )
    const all = JSON.stringify(modules)
    expect(all).toContain('/board/star')
    expect(all).toContain('4 places')
    expect(all).toContain('/discover/c')
    expect(all).not.toContain('/discover/d')
    expect(all).not.toContain('/discover/fallback')
    expect(modules.find((m) => m.type === 'image')?.src).toMatch(/^https:\/\/www\.fibi\.world\//)
  })

  it('uses the chosen board over the featured one', () => {
    const board = (id: string, featured: boolean) => ({
      id, name: id, public_description: null, cover_image_url: null, published_at: '',
      public_slug: id, author_name: 'A', place_count: 4, directory_featured: featured, primary_city: null,
    })
    const { modules, subject } = buildBoardDigestModules(
      [board('star', true), board('chosen', false)],
      [],
      'https://www.fibi.world',
      'chosen'
    )
    const all = JSON.stringify(modules)
    expect(all).toContain('/board/chosen')
    expect(all).not.toContain('/board/star')
    expect(subject).toBe('chosen and a few more places')
  })
})
