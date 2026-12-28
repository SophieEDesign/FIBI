import { describe, expect, it } from 'vitest'
import { checkFooterAddress } from '@/lib/email-footer-address'
import { htmlToPlainText } from '@/lib/email-plain-text'
import { EMAIL_TOKENS, wrapEmailWithLayout } from '@/lib/email-layout'
import { csvCell, toCsv } from '@/lib/csv'

describe('checkFooterAddress', () => {
  it.each([
    '',
    '   ',
    null,
    '[BUSINESS NAME], [POSTAL ADDRESS]',
    'FIBI. United Kingdom',
    'FIBI, UK',
    'FIBI 12 High St TBC',
    'todo 10 Downing St',
    'Your address, 1 High St',
    'FIBI2, London',
    '12345',
  ])('rejects %j', (value) => {
    const result = checkFooterAddress(value)
    expect(result.ok).toBe(false)
    expect(result.reason).toBeTruthy()
  })

  it.each([
    'FIBI Ltd, 12 High Street, London',
    'FIBI Ltd, PO Box 1234, Manchester',
    'FIBI Ltd, Registered office: The Mill House, Bath, BA1 1AA',
    'FIBI, c/o Business Centre, 71-75 Shelton Street, London WC2H 9JQ',
  ])('accepts %j', (value) => {
    expect(checkFooterAddress(value)).toEqual({ ok: true })
  })
})

describe('htmlToPlainText', () => {
  it('renders links as label and address', () => {
    expect(htmlToPlainText('<p><a href="https://fibi.world/?a=1&amp;b=2">Open <b>FIBI</b></a></p>')).toBe(
      'Open FIBI (https://fibi.world/?a=1&b=2)'
    )
  })

  it('keeps line breaks and collapses extra blank lines', () => {
    const text = htmlToPlainText(
      '<h1>Title</h1><p>One<br>Two</p><ul><li>A</li><li>B</li></ul><table><tr><td>Row 1</td></tr><tr><td>Row 2</td></tr></table><br><br><br><p>End</p>'
    )
    expect(text).toContain('Title\n\nOne\nTwo')
    expect(text).toMatch(/- A\n+- B/)
    expect(text).toMatch(/Row 1\n+Row 2/)
    expect(text).not.toMatch(/\n{3}/)
  })

  it('decodes entities', () => {
    expect(htmlToPlainText('<p>Tom &amp; Jerry&#39;s&nbsp;caf&eacute; &mdash; &#x263A;</p>')).toBe("Tom & Jerry's café — ☺")
  })

  it('drops the preheader, scripts and styles', () => {
    const text = htmlToPlainText(
      '<div style="display:none!important">Preview <span>inside</span><div>nested</div></div><style>p{}</style><script>alert(1)</script><p>Hello</p>'
    )
    expect(text).toBe('Hello')
  })

  it('keeps the layout footer', () => {
    const html = wrapEmailWithLayout('<p>Hi</p>', {
      preheader: 'Hidden preview',
      footerAddress: 'FIBI Ltd, 1 High St',
      unsubscribeUrl: 'https://www.fibi.world/unsubscribe?token=abc',
    })
    const text = htmlToPlainText(html)
    expect(text).not.toContain('Hidden preview')
    expect(text).toContain('receiving this because')
    expect(text).toContain('FIBI Ltd, 1 High St')
    expect(text).toContain('Unsubscribe (https://www.fibi.world/unsubscribe?token=abc)')
  })
})

describe('email logo', () => {
  it('uses the current mark and fixes saved HTML', () => {
    expect(EMAIL_TOKENS.logoUrl).toBe('https://www.fibi.world/fibi-mark.png')
    const old = ['https://fibi.world', 'logo' + '.png'].join('/')
    const html = wrapEmailWithLayout(`<img src="${old}" alt="FIBI" width="112" height="37" />`)
    expect(html).not.toContain(old)
    expect(html).toContain(`<img src="${EMAIL_TOKENS.logoUrl}" alt="FIBI" width="31" height="37" />`)
  })
})

describe('CSV escaping', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('a\nb')).toBe('"a\nb"')
    expect(csvCell(null)).toBe('')
    expect(csvCell(12)).toBe('12')
  })

  it('neutralises spreadsheet formulas', () => {
    for (const value of ['=1+1', '+44', '-2', '@SUM(A1)']) expect(csvCell(value)).toBe(`'${value}`)
    expect(csvCell('=A1,B1')).toBe('"\'=A1,B1"')
  })

  it('joins rows with CRLF', () => {
    expect(toCsv(['a', 'b'], [['x', 1]])).toBe('a,b\r\nx,1\r\n')
  })
})
