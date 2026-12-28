import { describe, expect, it } from 'vitest'
import { planBoardRoute } from '@/lib/board-route'

function place(id: string, latitude: number | null, longitude: number | null, category = 'attraction') {
  return { id, latitude, longitude, category }
}

const ids = (list: { id: string }[]) => list.map((p) => p.id)

describe('planBoardRoute', () => {
  it('orders nearby stops into one path and keeps unmapped places last', () => {
    const plan = planBoardRoute([
      place('b', 50.2, -5),
      place('none', null, null),
      place('d', 50.4, -5),
      place('a', 50.1, -5),
      place('c', 50.3, -5),
    ])
    expect(plan.isRoute).toBe(true)
    expect(plan.reordered).toBe(true)
    expect(ids(plan.stops)).toEqual(['d', 'c', 'b', 'a'])
    expect(ids(plan.items)).toEqual(['d', 'c', 'b', 'a', 'none'])
  })

  it('keeps the creator order on dated boards', () => {
    const items = [place('b', 50.2, -5), place('c', 50.3, -5), place('a', 50.1, -5)]
    const plan = planBoardRoute(items, { dated: true })
    expect(plan.isRoute).toBe(true)
    expect(plan.reordered).toBe(false)
    expect(ids(plan.items)).toEqual(['b', 'c', 'a'])
  })

  it('shows pins only when places are far apart', () => {
    const items = [place('bath', 51.38, -2.36), place('kielder', 55.23, -2.58)]
    const plan = planBoardRoute(items)
    expect(plan.isRoute).toBe(false)
    expect(plan.items).toBe(items)
  })

  it('shows pins only for long boards', () => {
    const items = Array.from({ length: 11 }, (_, i) => place(String(i), 50 + i * 0.01, -5))
    expect(planBoardRoute(items).isRoute).toBe(false)
    expect(planBoardRoute(items, { dated: true }).isRoute).toBe(false)
  })

  it('shows pins only for boards that are mostly events', () => {
    const items = [
      place('a', 50.1, -5, 'festival'),
      place('b', 50.2, -5, 'event'),
      place('c', 50.3, -5),
    ]
    expect(planBoardRoute(items).isRoute).toBe(false)
  })

  it('shows pins only when one leg is too long', () => {
    expect(planBoardRoute([place('a', 50, -5), place('b', 50.9, -5)]).isRoute).toBe(false)
  })

  it('does not route a single place', () => {
    expect(planBoardRoute([place('a', 50, -5)]).isRoute).toBe(false)
    expect(planBoardRoute([]).isRoute).toBe(false)
  })
})
