import { describe, expect, it } from 'vitest'
import {
  brl, countdownTo, daysUntil, nextOccurrence, parseMoneyToCents,
} from './format'

describe('parseMoneyToCents', () => {
  it('aceita formato brasileiro com milhar e vírgula', () => {
    expect(parseMoneyToCents('1.234,56')).toBe(123456)
  })

  it('aceita inteiro', () => {
    expect(parseMoneyToCents('4500')).toBe(450000)
  })

  it('aceita decimal com vírgula', () => {
    expect(parseMoneyToCents('12,5')).toBe(1250)
  })

  it('retorna 0 para texto inválido', () => {
    expect(parseMoneyToCents('abc')).toBe(0)
    expect(parseMoneyToCents('')).toBe(0)
  })
})

describe('brl', () => {
  it('formata centavos em Real', () => {
    expect(brl(123456)).toContain('1.234,56')
    expect(brl(0)).toContain('0,00')
  })
})

describe('countdownTo / daysUntil', () => {
  it('calcula dias, horas e minutos restantes', () => {
    const now = new Date(2026, 0, 1, 10, 0, 0)
    const target = new Date(2026, 0, 3, 12, 30, 0).toISOString()
    const cd = countdownTo(target, now)
    expect(cd.days).toBe(2)
    expect(cd.hours).toBe(2)
    expect(cd.minutes).toBe(30)
    expect(cd.isPast).toBe(false)
  })

  it('detecta data passada', () => {
    const cd = countdownTo('2020-01-01T00:00:00', new Date(2026, 0, 1))
    expect(cd.isPast).toBe(true)
  })

  it('daysUntil ignora a hora do dia', () => {
    expect(daysUntil('2026-01-11', new Date(2026, 0, 1, 23, 59))).toBe(10)
  })
})

describe('nextOccurrence (datas anuais)', () => {
  it('retorna este ano se ainda não passou', () => {
    const next = nextOccurrence('2020-06-15', true, new Date(2026, 0, 1))
    expect(next.getFullYear()).toBe(2026)
    expect(next.getMonth()).toBe(5)
  })

  it('rola para o ano seguinte quando a data já passou', () => {
    const next = nextOccurrence('2020-01-10', true, new Date(2026, 5, 1))
    expect(next.getFullYear()).toBe(2027)
  })

  it('não repete quando yearly=false', () => {
    const next = nextOccurrence('2020-01-10', false, new Date(2026, 5, 1))
    expect(next.getFullYear()).toBe(2020)
  })
})
