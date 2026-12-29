import { describe, expect, it } from 'vitest'
import {
  computeBalances, computeShares, splitCustom, splitEqual, suggestSettlements, totalByCategory,
} from './finance'
import type { Expense, ExpenseSplit } from './types'

const A = 'user-a'
const B = 'user-b'

describe('splitEqual', () => {
  it('divide igualmente em centavos', () => {
    expect(splitEqual(10000, [A, B])).toEqual([
      { userId: A, shareCents: 5000 },
      { userId: B, shareCents: 5000 },
    ])
  })

  it('distribui o resto de centavos sem perder nenhum', () => {
    const shares = splitEqual(10001, [A, B])
    expect(shares.reduce((s, x) => s + x.shareCents, 0)).toBe(10001)
    expect(shares[0].shareCents).toBe(5001)
  })

  it('funciona com três pessoas', () => {
    const shares = splitEqual(1000, [A, B, 'user-c'])
    expect(shares.reduce((s, x) => s + x.shareCents, 0)).toBe(1000)
  })
})

describe('splitCustom', () => {
  it('mantém valores personalizados corretos', () => {
    expect(splitCustom(10000, [
      { userId: A, shareCents: 7000 },
      { userId: B, shareCents: 3000 },
    ])).toEqual([
      { userId: A, shareCents: 7000 },
      { userId: B, shareCents: 3000 },
    ])
  })

  it('ajusta a diferença no primeiro item para fechar a soma', () => {
    const out = splitCustom(10000, [
      { userId: A, shareCents: 6000 },
      { userId: B, shareCents: 3000 },
    ])
    expect(out.reduce((s, x) => s + x.shareCents, 0)).toBe(10000)
  })
})

describe('computeShares (três modelos)', () => {
  it('equal: metade para cada', () => {
    expect(computeShares(8000, 'equal', [A, B])).toHaveLength(2)
  })

  it('payer: quem pagou continua dividindo igualmente (acerto via saldo)', () => {
    expect(computeShares(8000, 'payer', [A, B])).toEqual(splitEqual(8000, [A, B]))
  })

  it('custom: usa os valores informados', () => {
    expect(computeShares(8000, 'custom', [A, B], [
      { userId: A, shareCents: 3000 },
      { userId: B, shareCents: 5000 },
    ])).toEqual([
      { userId: A, shareCents: 3000 },
      { userId: B, shareCents: 5000 },
    ])
  })
})

function expense(partial: Partial<Expense>): Expense {
  return {
    id: 'e1', couple_id: 'c1', outing_id: null, trip_id: null,
    description: 'teste', category: 'Outros', amount_cents: 10000,
    paid_by: A, paid_at: '2026-01-01', status: 'paid', split_mode: 'equal',
    receipt_url: null, created_by: A, created_at: '2026-01-01T00:00:00Z',
    ...partial,
  }
}

describe('computeBalances + suggestSettlements', () => {
  it('quem pagou tudo tem saldo positivo; o outro deve metade', () => {
    const expenses = [expense({})]
    const splits: ExpenseSplit[] = [
      { id: 's1', couple_id: 'c1', expense_id: 'e1', user_id: A, share_cents: 5000, created_at: '' },
      { id: 's2', couple_id: 'c1', expense_id: 'e1', user_id: B, share_cents: 5000, created_at: '' },
    ]
    const balances = computeBalances(expenses, splits, [A, B])
    expect(balances.get(A)?.netCents).toBe(5000)
    expect(balances.get(B)?.netCents).toBe(-5000)

    const settlements = suggestSettlements(balances)
    expect(settlements).toEqual([{ fromUserId: B, toUserId: A, amountCents: 5000 }])
  })

  it('despesas pendentes NÃO entram no acerto', () => {
    const expenses = [expense({ status: 'pending' })]
    const splits: ExpenseSplit[] = [
      { id: 's1', couple_id: 'c1', expense_id: 'e1', user_id: A, share_cents: 5000, created_at: '' },
      { id: 's2', couple_id: 'c1', expense_id: 'e1', user_id: B, share_cents: 5000, created_at: '' },
    ]
    const balances = computeBalances(expenses, splits, [A, B])
    expect(balances.get(A)?.netCents).toBe(0)
    expect(suggestSettlements(balances)).toEqual([])
  })

  it('saldos opostos se anulam com transferências mínimas', () => {
    const expenses = [
      expense({ id: 'e1', amount_cents: 10000, paid_by: A }),
      expense({ id: 'e2', amount_cents: 4000, paid_by: B }),
    ]
    const splits: ExpenseSplit[] = [
      { id: 's1', couple_id: 'c1', expense_id: 'e1', user_id: A, share_cents: 5000, created_at: '' },
      { id: 's2', couple_id: 'c1', expense_id: 'e1', user_id: B, share_cents: 5000, created_at: '' },
      { id: 's3', couple_id: 'c1', expense_id: 'e2', user_id: A, share_cents: 2000, created_at: '' },
      { id: 's4', couple_id: 'c1', expense_id: 'e2', user_id: B, share_cents: 2000, created_at: '' },
    ]
    const settlements = suggestSettlements(computeBalances(expenses, splits, [A, B]))
    expect(settlements).toEqual([{ fromUserId: B, toUserId: A, amountCents: 3000 }])
  })
})

describe('totalByCategory', () => {
  it('soma em centavos por categoria, ordenado', () => {
    const out = totalByCategory([
      expense({ category: 'Alimentação', amount_cents: 1000 }),
      expense({ id: 'e2', category: 'Alimentação', amount_cents: 2500 }),
      expense({ id: 'e3', category: 'Transporte', amount_cents: 500 }),
    ])
    expect(out).toEqual([
      { category: 'Alimentação', cents: 3500 },
      { category: 'Transporte', cents: 500 },
    ])
  })
})
