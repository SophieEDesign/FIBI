import { describe, expect, it } from 'vitest'
import { formatCategoryLabel, parseCategories, withUsedCategories } from '@/lib/category-labels'

describe('formatCategoryLabel', () => {
  it('uses readable singular labels for known slugs', () => {
    expect(formatCategoryLabel('day_out')).toBe('Day out')
    expect(formatCategoryLabel('overnight_stay')).toBe('Overnight stay')
    expect(formatCategoryLabel('weekend_break')).toBe('Weekend break')
    expect(formatCategoryLabel('places_to_stay')).toBe('Place to stay')
    expect(formatCategoryLabel('festival')).toBe('Festival')
    expect(formatCategoryLabel('restaurant')).toBe('Food and drink')
  })

  it('tidies other underscore slugs', () => {
    expect(formatCategoryLabel('food_drink')).toBe('Food drink')
  })

  it('leaves custom and built-in categories as typed', () => {
    expect(formatCategoryLabel('brunch spots')).toBe('brunch spots')
    expect(formatCategoryLabel('Food')).toBe('Food')
  })

  it('reads the JSON array format', () => {
    expect(parseCategories('["day_out","Beach"]')).toEqual(['day_out', 'Beach'])
    expect(formatCategoryLabel('["day_out","Beach"]')).toBe('Day out')
    expect(formatCategoryLabel(null)).toBe('')
    expect(formatCategoryLabel('[]')).toBe('')
  })

  it('adds categories in use that are missing from the options', () => {
    expect(withUsedCategories(['Brunch'], ['Food', 'Brunch', 'day_out', 'day_out'], ['Food'])).toEqual([
      'Brunch',
      'day_out',
    ])
  })
})
