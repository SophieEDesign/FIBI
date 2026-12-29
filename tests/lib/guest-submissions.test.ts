import { describe, expect, it } from 'vitest'
import {
  classifyPastedSuggestUrl,
  isHoneypotFilled,
  isMapsUrl,
  isSourceOnlyUrl,
  sanitizePublicSubmissionInput,
  sanitizeSubmitterEmail,
  submissionStatusLabel,
  toPublicMatchCandidates,
  toPublicSubmissionView,
} from '@/lib/experiences/submissions'

describe('Guest suggestion helpers', () => {
  it('keeps Instagram, TikTok and Maps links in source_url rather than official_url', () => {
    expect(classifyPastedSuggestUrl('https://www.instagram.com/p/C9secret/')).toEqual({
      sourceUrl: 'https://www.instagram.com/p/C9secret/',
      officialUrl: null,
    })
    expect(classifyPastedSuggestUrl('https://www.tiktok.com/@foodie/video/987654321')).toEqual({
      sourceUrl: 'https://www.tiktok.com/@foodie/video/987654321',
      officialUrl: null,
    })
    expect(isMapsUrl('https://maps.app.goo.gl/abc123')).toBe(true)
    expect(isSourceOnlyUrl('https://www.google.com/maps/place/Stourhead')).toBe(true)
    expect(classifyPastedSuggestUrl('https://www.google.com/maps/place/Stourhead')).toEqual({
      sourceUrl: 'https://www.google.com/maps/place/Stourhead',
      officialUrl: null,
    })
  })

  it('treats a normal website as both the pasted source and the official website', () => {
    expect(classifyPastedSuggestUrl('https://www.nationaltrust.org.uk/visit/wiltshire/stourhead')).toEqual({
      sourceUrl: 'https://www.nationaltrust.org.uk/visit/wiltshire/stourhead',
      officialUrl: 'https://www.nationaltrust.org.uk/visit/wiltshire/stourhead',
    })
  })

  it('still rejects a social official_url, while allowing the same link as source_url', () => {
    const rejected = sanitizePublicSubmissionInput({
      name: 'Hidden Cove',
      official_url: 'https://www.instagram.com/p/C9secret/',
    })
    expect(rejected.ok).toBe(false)

    const cleaned = sanitizePublicSubmissionInput({
      name: 'Hidden Cove',
      source_url: 'https://www.instagram.com/p/C9secret/',
      official_url: 'https://hiddencove.example',
      submitter_email: 'Guest@Example.com',
      notes: 'private note',
    })
    expect(cleaned.ok).toBe(true)
    if (!cleaned.ok) return
    expect(cleaned.data.source_url).toBe('https://www.instagram.com/p/C9secret/')
    expect(cleaned.data.official_url).toBe('https://hiddencove.example/')
    expect(cleaned.data.submitter_email).toBe('guest@example.com')
    expect(Object.keys(cleaned.data)).not.toContain('notes')
  })

  it('validates optional guest emails and ignores blanks', () => {
    expect(sanitizeSubmitterEmail('')).toBeNull()
    expect(sanitizeSubmitterEmail('not-an-email')).toBeNull()
    expect(sanitizeSubmitterEmail('  Hello@Fibi.World ')).toBe('hello@fibi.world')

    const invalid = sanitizePublicSubmissionInput({
      name: 'Hidden Cove',
      submitter_email: 'not-an-email',
    })
    expect(invalid.ok).toBe(false)
  })

  it('treats a filled honeypot as a bot without needing other fields', () => {
    expect(isHoneypotFilled({ website: 'https://spam.example' })).toBe(true)
    expect(isHoneypotFilled({ website: '  ' })).toBe(false)
    expect(isHoneypotFilled({ name: 'Hidden Cove' })).toBe(false)
  })

  it('never returns guest emails or pasted source links on a public submission view', () => {
    const view = toPublicSubmissionView({
      id: 'sub-1',
      name: 'Hidden Cove',
      status: 'pending',
      city: 'Swanage',
      submitter_email: 'guest@example.com',
      source_url: 'https://www.instagram.com/p/C9secret/',
      submitted_as_guest: true,
      submitted_by: null,
      moderator_notes: 'internal',
    })
    expect(view).toMatchObject({ id: 'sub-1', name: 'Hidden Cove', status: 'pending' })
    expect(view).not.toHaveProperty('submitter_email')
    expect(view).not.toHaveProperty('source_url')
    expect(view).not.toHaveProperty('submitted_as_guest')
    expect(view).not.toHaveProperty('submitted_by')
    expect(view).not.toHaveProperty('moderator_notes')
  })

  it('returns only public match fields for the live Discover check', () => {
    expect(
      toPublicMatchCandidates([
        {
          name: 'Stourhead',
          slug: 'stourhead',
          whereLabel: 'Warminster',
          relation: 'exact_experience',
          experienceId: 'secret-id',
          confidenceScore: 0.99,
        } as never,
      ])
    ).toEqual([
      {
        name: 'Stourhead',
        slug: 'stourhead',
        whereLabel: 'Warminster',
        relation: 'exact_experience',
      },
    ])
  })

  it('uses friendly status labels', () => {
    expect(submissionStatusLabel('pending')).toBe('Being checked')
    expect(submissionStatusLabel('needs_changes')).toBe('Needs a bit more detail')
    expect(submissionStatusLabel('approved')).toBe('Live on FIBI')
    expect(submissionStatusLabel('rejected')).toBe('Not added this time')
    expect(submissionStatusLabel('duplicate')).toBe('Already on FIBI')
  })
})
