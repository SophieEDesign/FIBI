import { describe, expect, it } from 'vitest'
import { boardCategoryLabel, boardPlaceTitle, isBoardEventCategory } from '@/lib/board-place-labels'
import { isPastEditorialEvent } from '@/lib/experiences/editorial-collections'

describe('board place labels', () => {
  it('turns raw catalogue categories into card labels', () => {
    expect(boardCategoryLabel('day_out')).toBe('Day out')
    expect(boardCategoryLabel('festival')).toBe('Festival')
    expect(boardCategoryLabel('Food')).toBe('Food')
    expect(boardCategoryLabel('other')).toBeUndefined()
  })

  it('strips ticket-vendor noise from place titles', () => {
    expect(
      boardPlaceTitle({
        title: 'Sagrada Família - Official ticket vendors - Sagrada Familia',
      })
    ).toBe('Sagrada Família')
  })

  it('treats festivals and events as board events', () => {
    expect(isBoardEventCategory('festival')).toBe(true)
    expect(isBoardEventCategory('day_out')).toBe(false)
  })

  it('treats finished festivals as past events', () => {
    expect(
      isPastEditorialEvent(
        { category: 'event', start_date: '2026-11-12', end_date: '2026-12-27' },
        '2026-12-28'
      )
    ).toBe(true)
    expect(
      isPastEditorialEvent(
        { category: 'festival', start_date: '2027-08-06', end_date: '2027-08-30' },
        '2026-12-28'
      )
    ).toBe(false)
  })
})
