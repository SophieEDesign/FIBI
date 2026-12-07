import { describe, expect, it } from 'vitest'
import {
  firstNameFromFullName,
  personalizeEmailContent,
} from '@/lib/email-personalize'

describe('firstNameFromFullName', () => {
  it('takes the first word', () => {
    expect(firstNameFromFullName('Sophie Edgerley')).toBe('Sophie')
  })

  it('falls back when empty', () => {
    expect(firstNameFromFullName(null)).toBe('there')
    expect(firstNameFromFullName('')).toBe('there')
    expect(firstNameFromFullName('   ')).toBe('there')
  })
})

describe('personalizeEmailContent', () => {
  it('replaces {first_name}', () => {
    expect(personalizeEmailContent('Hi {first_name},', { fullName: 'Alex Smith' })).toBe(
      'Hi Alex,'
    )
  })

  it('replaces {{first_name}}', () => {
    expect(personalizeEmailContent('Hi {{first_name}},', { fullName: 'Alex' })).toBe('Hi Alex,')
  })

  it('escapes HTML in names', () => {
    expect(
      personalizeEmailContent('Hi {first_name},', { fullName: '<script>x</script> Doe' })
    ).toBe('Hi &lt;script&gt;x&lt;/script&gt;,')
  })

  it('uses explicit firstName when provided', () => {
    expect(personalizeEmailContent('Hi {first_name},', { firstName: 'Sam' })).toBe('Hi Sam,')
  })
})
