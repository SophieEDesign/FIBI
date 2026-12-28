import { describe, expect, it } from 'vitest'
import {
  sanitizeBoardClaimInput,
  sanitizeBoardCreditInput,
} from '@/lib/board-claim'
import { boardCreditLine } from '@/lib/board-credit'

describe('sanitizeBoardClaimInput', () => {
  it('trims and accepts a valid claim', () => {
    const result = sanitizeBoardClaimInput({
      claimant_name: '  Ada  Lovelace ',
      claimant_email: ' Ada@Example.com ',
      claimant_handle: ' @ada ',
      message: ' This is my Cornwall board. ',
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data).toEqual({
      claimant_name: 'Ada Lovelace',
      claimant_email: 'ada@example.com',
      claimant_handle: '@ada',
      message: 'This is my Cornwall board.',
    })
  })

  it('rejects a missing name or invalid email', () => {
    expect(sanitizeBoardClaimInput({ claimant_email: 'ada@example.com' }).ok).toBe(false)
    expect(
      sanitizeBoardClaimInput({
        claimant_name: 'Ada',
        claimant_email: 'not-an-email',
      }).ok
    ).toBe(false)
  })
})

describe('sanitizeBoardCreditInput', () => {
  it('only marks credit approved when a label is present', () => {
    expect(
      sanitizeBoardCreditInput({
        public_credit_label: '  Curated by FIBI ',
        public_credit_approved: true,
        claim_enabled: true,
      })
    ).toEqual({
      public_credit_label: 'Curated by FIBI',
      public_credit_handle: null,
      public_credit_approved: true,
      claim_enabled: true,
    })

    expect(
      sanitizeBoardCreditInput({
        public_credit_approved: true,
        claim_enabled: false,
      }).public_credit_approved
    ).toBe(false)
  })
})

describe('boardCreditLine', () => {
  it('keeps the existing author line when credit is not approved', () => {
    expect(
      boardCreditLine({
        author_name: 'Traveller',
        public_credit_label: 'Curated by FIBI',
        public_credit_approved: false,
      })
    ).toBe('By Traveller')
  })

  it('shows approved credit as the label, with an optional handle', () => {
    expect(
      boardCreditLine({
        author_name: 'Traveller',
        public_credit_label: 'Curated by FIBI',
        public_credit_approved: true,
      })
    ).toBe('Curated by FIBI')

    expect(
      boardCreditLine({
        author_name: 'Traveller',
        public_credit_label: 'Ada',
        public_credit_handle: '@ada',
        public_credit_approved: true,
      })
    ).toBe('Ada · @ada')
  })
})
