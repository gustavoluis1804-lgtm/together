import { describe, expect, it } from 'vitest'
import { canViewSurpriseDetail } from './store'

const CREATOR = 'user-creator'
const PARTNER = 'user-partner'
const FUTURE = '2999-01-01T00:00:00.000Z'
const PAST = '2000-01-01T00:00:00.000Z'

describe('canViewSurpriseDetail (regra do Modo Surpresa)', () => {
  it('o criador sempre vê os próprios detalhes', () => {
    expect(canViewSurpriseDetail({ createdBy: CREATOR, currentUserId: CREATOR, revealAt: FUTURE })).toBe(true)
  })

  it('o parceiro NÃO vê antes da revelação', () => {
    expect(canViewSurpriseDetail({ createdBy: CREATOR, currentUserId: PARTNER, revealAt: FUTURE })).toBe(false)
  })

  it('o parceiro vê depois da revelação', () => {
    expect(canViewSurpriseDetail({ createdBy: CREATOR, currentUserId: PARTNER, revealAt: PAST })).toBe(true)
  })

  it('visitante deslogado nunca vê antes da hora', () => {
    expect(canViewSurpriseDetail({ createdBy: CREATOR, currentUserId: null, revealAt: FUTURE })).toBe(false)
  })

  it('respeita o instante exato da revelação', () => {
    const reveal = '2026-06-01T12:00:00.000Z'
    expect(canViewSurpriseDetail({
      createdBy: CREATOR, currentUserId: PARTNER, revealAt: reveal,
      now: new Date('2026-06-01T11:59:59.000Z'),
    })).toBe(false)
    expect(canViewSurpriseDetail({
      createdBy: CREATOR, currentUserId: PARTNER, revealAt: reveal,
      now: new Date('2026-06-01T12:00:00.000Z'),
    })).toBe(true)
  })
})
