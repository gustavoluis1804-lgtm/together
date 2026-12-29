import { describe, expect, it } from 'vitest'
import { expandEvents, monthGrid, nextEventOccurrence } from './calendar'
import type { EventItem } from './types'

function ev(partial: Partial<EventItem>): EventItem {
  return {
    id: 'ev1', couple_id: 'c1', title: 'Teste', description: null,
    category: 'encontro', starts_at: '2026-01-06T19:00:00.000Z', ends_at: null,
    location: null, lat: null, lng: null, color: '#3985F5', status: 'planned',
    recurrence: 'none', recurrence_until: null, reminder_minutes: 60,
    created_by: 'u1', created_at: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

const janStart = new Date(2026, 0, 1)
const janEnd = new Date(2026, 0, 31, 23, 59)

describe('expandEvents', () => {
  it('evento único aparece uma vez', () => {
    const occ = expandEvents([ev({})], janStart, janEnd)
    expect(occ).toHaveLength(1)
  })

  it('evento semanal se repete ~4-5x em janeiro/2026', () => {
    const occ = expandEvents([ev({ recurrence: 'weekly' })], janStart, janEnd)
    expect(occ.length).toBeGreaterThanOrEqual(4)
    expect(occ.length).toBeLessThanOrEqual(5)
  })

  it('respeita recurrence_until', () => {
    const occ = expandEvents(
      [ev({ recurrence: 'monthly', starts_at: '2026-01-15T19:00:00.000Z', recurrence_until: '2026-03-31T00:00:00.000Z' })],
      new Date(2026, 0, 1), new Date(2026, 11, 31)
    )
    expect(occ).toHaveLength(3) // jan, fev, mar
  })

  it('evento cancelado nunca aparece', () => {
    expect(expandEvents([ev({ status: 'cancelled', recurrence: 'weekly' })], janStart, janEnd)).toHaveLength(0)
  })

  it('evento anual aparece no mesmo mês/dia do ano seguinte', () => {
    const occ = expandEvents(
      [ev({ recurrence: 'yearly', starts_at: '2025-06-20T19:00:00.000Z' })],
      new Date(2026, 0, 1), new Date(2026, 11, 31)
    )
    expect(occ).toHaveLength(1)
    expect(occ[0].date.getFullYear()).toBe(2026)
    expect(occ[0].date.getMonth()).toBe(5)
  })
})

describe('nextEventOccurrence', () => {
  it('acha a próxima ocorrência recorrente no futuro', () => {
    const occ = nextEventOccurrence([ev({ recurrence: 'weekly' })], new Date(2026, 0, 7))
    expect(occ).not.toBeNull()
    expect(occ!.date.getTime()).toBeGreaterThan(new Date(2026, 0, 7).getTime())
  })

  it('retorna null sem eventos', () => {
    expect(nextEventOccurrence([], new Date())).toBeNull()
  })
})

describe('monthGrid', () => {
  it('tem 42 dias e começa numa segunda-feira', () => {
    const grid = monthGrid(2026, 0)
    expect(grid).toHaveLength(42)
    expect(grid[0].getDay()).toBe(1) // segunda
    expect(grid.some((d) => d.getDate() === 1 && d.getMonth() === 0)).toBe(true)
  })
})
