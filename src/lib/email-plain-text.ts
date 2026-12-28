/** Turns email HTML into a readable plain-text part. */

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ',
  zwnj: '', zwj: '', shy: '',
  ndash: '–', mdash: '—', hellip: '…', middot: '·', bull: '•',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', sbquo: '‚', bdquo: '„',
  laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™', pound: '£', euro: '€',
  yen: '¥', cent: '¢', deg: '°', times: '×', rarr: '→', larr: '←', uarr: '↑', darr: '↓',
  eacute: 'é', egrave: 'è', agrave: 'à', aacute: 'á', oacute: 'ó', iacute: 'í', uacute: 'ú',
  ntilde: 'ñ', ccedil: 'ç', uuml: 'ü', ouml: 'ö', auml: 'ä',
}

export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match
    }
    return ENTITIES[code] ?? ENTITIES[code.toLowerCase()] ?? match
  })
}

function attr(tag: string, name: string): string {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return m ? m[1] ?? m[2] ?? m[3] ?? '' : ''
}

function isHidden(tag: string): boolean {
  const style = attr(tag, 'style').replace(/\s+/g, '').toLowerCase()
  return (
    /data-(skip-in-text|id=["']__react-email-preview|fibi-preheader)/i.test(tag) ||
    /(^|;)display:none/.test(style) ||
    (/(^|;)max-height:0/.test(style) && /opacity:0/.test(style))
  )
}

/** Remove hidden elements (preheaders), including anything nested inside them. */
function stripHidden(html: string): string {
  const open = /<([a-z][a-z0-9]*)\b[^>]*>/gi
  let out = ''
  let from = 0
  let m: RegExpExecArray | null
  while ((m = open.exec(html))) {
    if (!isHidden(m[0])) continue
    out += html.slice(from, m.index)
    const tag = m[1].toLowerCase()
    let end = open.lastIndex
    if (!['img', 'br', 'hr', 'input', 'meta', 'link'].includes(tag) && !m[0].endsWith('/>')) {
      const pair = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi')
      pair.lastIndex = end
      let depth = 1
      let p: RegExpExecArray | null
      while (depth > 0 && (p = pair.exec(html))) {
        depth += p[1] ? -1 : 1
        end = pair.lastIndex
      }
    }
    from = end
    open.lastIndex = end
  }
  return out + html.slice(from)
}

function inlineText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<img\b[^>]*>/gi, (tag) => attr(tag, 'alt'))
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\s+/g, ' ')
    .trim()
}

export function htmlToPlainText(html: string | null | undefined): string {
  if (!html) return ''
  let s = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<![^>]*>/g, '')
    .replace(/<(head|script|style|title|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
  s = stripHidden(s)
  s = s.replace(/\s+/g, ' ')

  // Links become placeholders so their text isn't touched by later steps.
  s = s.replace(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi, (_m, attrs: string, inner: string) => {
    const label = inlineText(inner)
    const href = decodeHtmlEntities(attr(` ${attrs}`, 'href')).trim()
    const usable = href && !href.startsWith('#') && !/^javascript:/i.test(href)
    const shown = href.replace(/^mailto:/i, '')
    let text = label
    if (usable) text = !label || label === shown ? shown : `${label} (${shown})`
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  })

  s = s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<hr\s*\/?>/gi, '\n\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/li\s*>/gi, '\n')
    .replace(/<\/?(td|th)\b[^>]*>/gi, ' ')
    .replace(/<\/(p|h[1-6]|ul|ol|blockquote)\s*>/gi, '\n\n')
    .replace(/<(p|h[1-6]|ul|ol|blockquote)\b[^>]*>/gi, '\n')
    .replace(/<\/?(tr|div|table|section|header|footer|center)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')

  return decodeHtmlEntities(s)
    .replace(/[\u200B-\u200D\uFEFF\u034F\u00AD]/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t\u00A0]+/g, ' ').trim())
    .filter((line) => line !== '-')
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
